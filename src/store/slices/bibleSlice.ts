import type { StateCreator } from 'zustand'
import type { AppState, BibleSlice } from '../types'
import { bibleSource } from '../../services/bible'

export const createBibleSlice: StateCreator<AppState, [], [], BibleSlice> = (set, get) => ({
  translations: [],
  activeTranslationId: '',
  books: [],
  activeBookId: 'JHN',
  activeChapter: 3,
  chapterVerses: [],
  loadingChapter: false,

  selection: [],

  searchQuery: '',
  searchResults: [],
  searching: false,

  installProgress: {},
  installError: {},

  async setTranslation(id) {
    const books = await bibleSource.getBooks(id)
    set({ activeTranslationId: id, books })

    // Keep the book/chapter if the newly chosen translation has it; jump to
    // Genesis 1 when switching to a translation that lacks this book entirely.
    const targetBook = books.find((b) => b.id === get().activeBookId) ?? books[0]
    if (targetBook) {
      const chapter = Math.min(get().activeChapter, targetBook.chapterCount)
      await get().openChapter(targetBook.id, chapter)
    } else {
      set({ chapterVerses: [], selection: [] })
    }
  },

  async openChapter(bookId, chapter) {
    set({ activeBookId: bookId, activeChapter: chapter, loadingChapter: true })
    const chapterVerses = await bibleSource.getChapter(get().activeTranslationId, bookId, chapter)
    set({ chapterVerses, loadingChapter: false, selection: [] })
  },

  async stepChapter(delta) {
    const { books, activeBookId, activeChapter } = get()
    const book = books.find((b) => b.id === activeBookId)
    if (!book) return false

    const targetChapter = activeChapter + delta
    if (targetChapter >= 1 && targetChapter <= book.chapterCount) {
      await get().openChapter(book.id, targetChapter)
      return true
    }

    const index = books.indexOf(book)
    const neighbour = books[index + delta]
    if (!neighbour) return false

    await get().openChapter(neighbour.id, delta > 0 ? 1 : neighbour.chapterCount)
    return true
  },

  toggleVerse(verse, extend) {
    const { selection } = get()
    if (!extend) {
      set({ selection: selection.includes(verse) && selection.length === 1 ? [] : [verse] })
      return
    }
    // Shift-click extends from the first selected verse to the clicked one.
    if (selection.length === 0) {
      set({ selection: [verse] })
      return
    }
    const anchor = selection[0]
    const [lo, hi] = anchor <= verse ? [anchor, verse] : [verse, anchor]
    const range = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)
    set({ selection: anchor <= verse ? range : range.reverse() })
  },

  selectOnly(verse) {
    set({ selection: [verse] })
  },

  clearSelection() {
    set({ selection: [] })
  },

  async runSearch(query) {
    set({ searchQuery: query })
    if (query.trim().length < 2) {
      set({ searchResults: [], searching: false })
      return
    }
    set({ searching: true })
    const results = await bibleSource.search(get().activeTranslationId, query)
    // Discard results for a query the operator has already moved on from.
    if (get().searchQuery === query) {
      set({ searchResults: results, searching: false })
    }
  },

  clearSearch() {
    set({ searchQuery: '', searchResults: [], searching: false })
  },

  async jumpToReference(reference) {
    const verses = await bibleSource.lookupReference(get().activeTranslationId, reference)
    if (verses.length === 0) return false
    const first = verses[0]
    await get().openChapter(first.bookId, first.chapter)
    set({ selection: verses.map((v) => v.verse) })
    return true
  },

  async refreshTranslations() {
    set({ translations: await bibleSource.listTranslations() })
  },

  async installTranslation(id) {
    const { [id]: _cleared, ...remainingErrors } = get().installError
    set({ installError: remainingErrors })

    try {
      await bibleSource.install(id)
      await get().refreshTranslations()

      // First pack on a fresh machine: open it straight away so the operator
      // lands in the reader instead of an empty screen.
      if (!get().activeTranslationId) {
        await get().setTranslation(id)
        set({ panelTab: 'design' })
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      set({ installError: { ...get().installError, [id]: message } })
    } finally {
      const { [id]: _done, ...remainingProgress } = get().installProgress
      set({ installProgress: remainingProgress })
    }
  },

  async uninstallTranslation(id) {
    await bibleSource.uninstall(id)
    await get().refreshTranslations()

    if (get().activeTranslationId !== id) return

    // Fall back to another installed pack, or empty the reader if that was the
    // last one, rather than leaving the UI pointed at something now gone.
    const fallback = get().translations.find((t) => t.installed)
    if (fallback) {
      await get().setTranslation(fallback.id)
    } else {
      set({ activeTranslationId: '', books: [], chapterVerses: [], selection: [] })
    }
  },

  dismissInstallError(id) {
    const { [id]: _cleared, ...rest } = get().installError
    set({ installError: rest })
  },

  async sideloadTranslation(file, meta) {
    await bibleSource.sideload(file, meta)
    await get().refreshTranslations()

    // First pack on a fresh machine: open it so the operator lands in the
    // reader rather than being left staring at the empty state they just fixed.
    if (!get().activeTranslationId) {
      const installed = get().translations.find((t) => t.installed)
      if (installed) {
        await get().setTranslation(installed.id)
        set({ panelTab: 'design' })
      }
    }
  },
})
