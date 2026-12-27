import type { Book } from '../../types/bible'
import { matchBooks } from '../../data/bibleMeta'

export interface ParsedReference {
  bookId: string
  chapter: number
  verseStart?: number
  verseEnd?: number
}

export interface ReferencePreview {
  /** Books matched immediately as the operator types ("kis", "1 yoh", "kpr"). */
  bookMatches: Book[]
  /** Parsed chapter/verse reference when the query includes a valid chapter. */
  reference: ParsedReference | null
}

/**
 * Parses references the way a person types them under time pressure:
 * "yoh 3:16", "yoh 3.16", "yoh 3 16", "yoh3:16", "1kor13:4-7", "Yohanes 3".
 *
 * Book matching delegates to `matchBooks` so bilingual names (ID/EN), USFM
 * codes, and common church aliases ("kpr", "kis", "mzm", "ps", "flp") all work.
 *
 * Shared by every BibleSource: the rules an operator types under are the same
 * whether the verses come from a mock, from SQLite, or from anywhere else.
 */
export function parseReference(input: string, books: Book[]): ParsedReference | null {
  const cleaned = input.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!cleaned) return null

  // Allows "yoh 3:16", "yoh 3.16", "yoh 3 16", "yoh3:16-18", "1 kor 13:4",
  // and tolerates a trailing ":" / "." / "-" mid-keystroke ("yoh 3:").
  const match = cleaned.match(
    /^([1-3]?\s*[a-z][a-z\s-]*?)\s*(\d+)(?:\s*(?:[:.]|\s)\s*(\d+)?(?:\s*-\s*(\d+)?)?)?$/,
  )
  if (!match) return null

  const [, rawBook, chapterStr, verseStartStr, verseEndStr] = match
  const bookQuery = rawBook.trim()
  if (!bookQuery) return null

  const book = matchBooks(bookQuery, books, 1)[0]
  if (!book) return null

  const chapter = Number(chapterStr)
  if (chapter < 1 || chapter > book.chapterCount) return null

  const verseStart = verseStartStr ? Number(verseStartStr) : undefined
  const verseEnd = verseEndStr ? Number(verseEndStr) : undefined
  if (verseStart !== undefined && verseStart < 1) return null
  if (verseEnd !== undefined && (verseStart === undefined || verseEnd < verseStart)) {
    return { bookId: book.id, chapter, verseStart }
  }

  return {
    bookId: book.id,
    chapter,
    verseStart,
    verseEnd,
  }
}

/**
 * Resolves instant book suggestions and (when present) a full chapter/verse
 * reference so the UI can react immediately on every keystroke.
 */
export function parseReferencePreview(input: string, books: Book[]): ReferencePreview {
  const cleaned = input.trim()
  if (!cleaned) return { bookMatches: [], reference: null }

  const reference = parseReference(cleaned, books)
  if (reference) {
    const matched = books.find((b) => b.id === reference.bookId)
    return {
      bookMatches: matched ? [matched] : [],
      reference,
    }
  }

  // Only treat text as a book prefix when it looks like a book name (e.g.
  // "kis", "1 yoh", "1kor") — not random punctuation or pure digits.
  if (!/^[1-3]?\s*[a-z][a-z\s-]*$/i.test(cleaned)) {
    return { bookMatches: [], reference: null }
  }

  return {
    bookMatches: matchBooks(cleaned, books, 5),
    reference: null,
  }
}
