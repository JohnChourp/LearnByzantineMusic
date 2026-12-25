import type { Translation } from '@jsverse/transloco';

/**
 * Texts the port needs and the native app has no resource for, by language. Every key starts with `port_`, so it
 * can never be a native one (`strings.spec.ts`). They go once the port is done.
 */
export const PORT_STRINGS: Readonly<Record<'el' | 'en', Translation>> = {
  el: {
    // «Σημειώσεις»: the native app crashes where the database cannot be read or written (ClickUp 1amndjntq9e).
    port_notes_load_failed: 'Οι σημειώσεις δεν διαβάστηκαν. Κλείσε τη σελίδα και άνοιξέ την ξανά.',
    port_notes_change_failed: 'Η αλλαγή δεν αποθηκεύτηκε. Δοκίμασε ξανά.',
    // Natively only «Νέα σημείωση» begins a note, and `notes_editor_no_note_hint` says so (ClickUp 1amndjnxbw4).
    port_notes_no_note_hint: 'Γράψε στα πεδία από πάνω ή πάτησε «Νέα σημείωση» για να ξεκινήσεις.',
    // The app is an aid and does not replace a teacher (owner's decision, 2026-12-22, ClickUp 1amndjnx8mc).
    port_aid_message:
      'Η εφαρμογή είναι βοήθημα για τη θεωρία και την εξάσκηση. Δεν αντικαθιστά τον δάσκαλο: το πώς κινείται και πώς δονείται η φωνή το μαθαίνεις κοντά σε έναν ψάλτη, με το αυτί και με τη μίμηση.',
    port_aid_learning_path: 'Δίπλα στον δάσκαλό σου, όχι στη θέση του.',
    port_aid_melody_trainer: 'Μετρά το ύψος και τον χρόνο. Το ύφος και τις δονήσεις της φωνής τα ακούει ο δάσκαλος.',
    port_aid_analysis: 'Μετρά μόνο το ύψος της φωνής. Το ύφος και τις δονήσεις της τα ακούει ο δάσκαλος.',
    // `lectern_how_body` without the volume keys, which an iPhone gives to no app (ClickUp 1amndjntq9e).
    port_lectern_how_body_iphone:
      'Για να γυρίσεις σελίδα: πάτησε δεξιά ή αριστερά στη σελίδα, ή σύρε την· δουλεύει και πεντάλ Bluetooth. Ένα πάτημα στη μέση κρύβει και δείχνει τις μπάρες. Η οθόνη μένει αναμμένη όσο διαβάζεις και γυρίζει και οριζόντια. Στη μπάρα του ίσου διαλέγεις ήχο, μεταφορά βάσης και «Ίσον σε…»: ισχύουν από εκείνη τη σελίδα, ώσπου να ορίσεις άλλον ήχο σε επόμενη.',
  },
  en: {
    port_notes_load_failed: 'The notes could not be read. Close the page and open it again.',
    port_notes_change_failed: 'The change was not saved. Try again.',
    port_notes_no_note_hint: 'Write in the fields above or tap “New note” to start.',
    port_aid_message:
      'This app is an aid for theory and practice. It does not replace a teacher: how the voice moves and vibrates is learned beside a chanter, by listening and imitating.',
    port_aid_learning_path: 'Beside your teacher, not in place of one.',
    port_aid_melody_trainer:
      "It measures pitch and timing. Style and the way the voice vibrates are for a teacher's ear.",
    port_aid_analysis:
      "It measures only the pitch of your voice. Style and the way it vibrates are for a teacher's ear.",
    port_lectern_how_body_iphone:
      'To turn a page: tap the right or left side of the page, or swipe it; a Bluetooth pedal works too. A tap in the middle hides and shows the bars. The screen stays on while you read, and it also turns sideways. In the ison bar you choose the mode, the base transposition and "Ison on…": they apply from that page on, until you set another mode on a later one.',
  },
};
