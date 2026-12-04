package com.johnchourp.learnbyzantinemusic.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.json.JSONException;

/**
 * Reads what the native app (v1.19.3 and earlier) left on this phone, for the move of a user's data to this app
 * (ClickUp 1amndjntq99). Its TypeScript side is {@code src/app/prefs/legacy-data.ts}.
 *
 * <p>It only reads: it never writes or deletes an old file, which stay until the native app is retired (subtask 14).
 * A Room database is opened without creating it and in its own WAL mode, and closing it may only fold its write-ahead
 * log into the file, which leaves every row as it was.
 */
@CapacitorPlugin(name = "LegacyData")
public class LegacyDataPlugin extends Plugin {
    /** A SharedPreferences file, a database file or a table: a plain name, never a path. */
    private static final Pattern NAME = Pattern.compile("[A-Za-z0-9_]+(\\.db)?");

    private static final int MAX_PAGE = 1000;

    /**
     * Every entry of each SharedPreferences file named in {@code stores} that exists, each with its type, since
     * a stored int and a stored string of the same digits are different things to the native app.
     */
    @PluginMethod
    public void readPreferences(PluginCall call) {
        JSArray names = call.getArray("stores");
        if (names == null) {
            call.reject("stores is required");
            return;
        }
        try {
            File dir = new File(getContext().getApplicationInfo().dataDir, "shared_prefs");
            JSArray stores = new JSArray();
            for (String name : names.<String>toList()) {
                if (!NAME.matcher(name).matches() || name.endsWith(".db")) {
                    call.reject("not a preferences file name: " + name);
                    return;
                }
                if (!new File(dir, name + ".xml").isFile()) {
                    continue;
                }
                SharedPreferences prefs = getContext().getSharedPreferences(name, Context.MODE_PRIVATE);
                JSArray entries = new JSArray();
                for (Map.Entry<String, ?> entry : prefs.getAll().entrySet()) {
                    JSObject typed = typed(entry.getValue());
                    if (typed != null) {
                        typed.put("key", entry.getKey());
                        entries.put(typed);
                    }
                }
                JSObject store = new JSObject();
                store.put("fileName", name);
                store.put("entries", entries);
                stores.put(store);
            }
            JSObject result = new JSObject();
            result.put("stores", stores);
            call.resolve(result);
        } catch (JSONException | RuntimeException e) {
            call.reject("the native preferences could not be read", e);
        }
    }

    /** Up to {@code limit} rows of {@code table} in a Room database, from {@code offset}, in primary-key order. */
    @PluginMethod
    public void readTable(PluginCall call) {
        String file = call.getString("file", "");
        String table = call.getString("table", "");
        String orderBy = call.getString("orderBy", "");
        int offset = Math.max(0, call.getInt("offset", 0));
        int limit = Math.min(MAX_PAGE, Math.max(1, call.getInt("limit", MAX_PAGE)));
        if (!NAME.matcher(file).matches()
                || !file.endsWith(".db")
                || !NAME.matcher(table).matches()
                || !NAME.matcher(orderBy).matches()) {
            call.reject("not a database, table or column name");
            return;
        }
        File path = getContext().getDatabasePath(file);
        JSObject result = new JSObject();
        if (!path.isFile()) {
            result.put("exists", false);
            result.put("rows", new JSArray());
            call.resolve(result);
            return;
        }
        // Read and write, never create: a read-only open of a database in WAL mode may fail on its shared memory
        // file. Only SELECT runs on it. In WAL mode, as Room keeps it: without the flag Android would switch the
        // file to a rollback journal on open (seen on the emulator, ClickUp 1amndjntq99).
        try (SQLiteDatabase db = SQLiteDatabase.openDatabase(
                        path.getPath(),
                        null,
                        SQLiteDatabase.OPEN_READWRITE | SQLiteDatabase.ENABLE_WRITE_AHEAD_LOGGING);
                Cursor cursor = db.rawQuery(
                        "SELECT * FROM `" + table + "` ORDER BY `" + orderBy + "` LIMIT ? OFFSET ?",
                        new String[] {String.valueOf(limit), String.valueOf(offset)})) {
            JSArray columns = new JSArray();
            for (String column : cursor.getColumnNames()) {
                columns.put(column);
            }
            JSArray rows = new JSArray();
            while (cursor.moveToNext()) {
                JSArray row = new JSArray();
                for (int i = 0; i < cursor.getColumnCount(); i++) {
                    switch (cursor.getType(i)) {
                        case Cursor.FIELD_TYPE_NULL:
                            row.put(JSObject.NULL);
                            break;
                        case Cursor.FIELD_TYPE_INTEGER:
                            row.put(cursor.getLong(i));
                            break;
                        case Cursor.FIELD_TYPE_FLOAT:
                            row.put(cursor.getDouble(i));
                            break;
                        default:
                            row.put(cursor.getString(i));
                    }
                }
                rows.put(row);
            }
            result.put("exists", true);
            result.put("columns", columns);
            result.put("rows", rows);
            call.resolve(result);
        } catch (JSONException | RuntimeException e) {
            // A JSONException: a REAL that is not a number, which no column of these tables holds.
            call.reject("the native database " + file + " could not be read", e);
        }
    }

    /** The folder and file permissions this app holds across restarts: they stay with the applicationId. */
    @PluginMethod
    public void persistedUriPermissions(PluginCall call) {
        JSArray grants = new JSArray();
        for (UriPermission permission : getContext().getContentResolver().getPersistedUriPermissions()) {
            JSObject grant = new JSObject();
            grant.put("uri", permission.getUri().toString());
            grant.put("read", permission.isReadPermission());
            grant.put("write", permission.isWritePermission());
            grants.put(grant);
        }
        JSObject result = new JSObject();
        result.put("grants", grants);
        call.resolve(result);
    }

    /** A stored value with its type, as {@code {type, value}}; a set of strings in a stable order. */
    private static JSObject typed(Object value) {
        JSObject typed = new JSObject();
        if (value instanceof Integer) {
            typed.put("type", "INT");
            typed.put("value", value);
        } else if (value instanceof Long) {
            typed.put("type", "LONG");
            // A long beyond 2^53 does not survive a JavaScript number: it travels as its digits.
            typed.put("value", value.toString());
        } else if (value instanceof Boolean) {
            typed.put("type", "BOOLEAN");
            typed.put("value", value);
        } else if (value instanceof Float) {
            typed.put("type", "FLOAT");
            typed.put("value", value.toString());
        } else if (value instanceof String) {
            typed.put("type", "STRING");
            typed.put("value", value);
        } else if (value instanceof Set) {
            List<String> members = new ArrayList<>();
            for (Object member : (Set<?>) value) {
                members.add(String.valueOf(member));
            }
            Collections.sort(members);
            typed.put("type", "STRING_SET");
            typed.put("value", new JSArray(members));
        } else {
            return null;
        }
        return typed;
    }
}
