import { describe, expect, test } from 'bun:test'
import { booksFor, matchBooks } from '../../data/bibleMeta'
import { parseReference, parseReferencePreview } from './parseReference'

const idBooks = booksFor('ind')
const enBooks = booksFor('eng')

describe('matchBooks', () => {
  test('matches Indonesian abbreviations and aliases immediately', () => {
    expect(matchBooks('kis', idBooks)[0]?.id).toBe('ACT')
    expect(matchBooks('kpr', idBooks)[0]?.id).toBe('ACT')
    expect(matchBooks('yoh', idBooks)[0]?.id).toBe('JHN')
    expect(matchBooks('mzm', idBooks)[0]?.id).toBe('PSA')
    expect(matchBooks('flp', idBooks)[0]?.id).toBe('PHP')
    expect(matchBooks('1 yoh', idBooks)[0]?.id).toBe('1JN')
    expect(matchBooks('1kor', idBooks)[0]?.id).toBe('1CO')
  })

  test('works bilingually across Indonesian and English translations', () => {
    expect(matchBooks('acts', idBooks)[0]?.id).toBe('ACT')
    expect(matchBooks('john', idBooks)[0]?.id).toBe('JHN')
    expect(matchBooks('kis', enBooks)[0]?.id).toBe('ACT')
    expect(matchBooks('yoh', enBooks)[0]?.id).toBe('JHN')
  })

  test('returns empty for non-book verse search words', () => {
    expect(matchBooks('kasih', idBooks)).toEqual([])
    expect(matchBooks('gembala', idBooks)).toEqual([])
  })
})

describe('parseReference', () => {
  test('parses colon, dot, space, compact, and range formats', () => {
    expect(parseReference('yoh 3:16', idBooks)).toEqual({
      bookId: 'JHN',
      chapter: 3,
      verseStart: 16,
      verseEnd: undefined,
    })
    expect(parseReference('yoh 3.16', idBooks)).toEqual({
      bookId: 'JHN',
      chapter: 3,
      verseStart: 16,
      verseEnd: undefined,
    })
    expect(parseReference('yoh 3 16', idBooks)).toEqual({
      bookId: 'JHN',
      chapter: 3,
      verseStart: 16,
      verseEnd: undefined,
    })
    expect(parseReference('yoh3:16-18', idBooks)).toEqual({
      bookId: 'JHN',
      chapter: 3,
      verseStart: 16,
      verseEnd: 18,
    })
    expect(parseReference('1kor13:4', idBooks)).toEqual({
      bookId: '1CO',
      chapter: 13,
      verseStart: 4,
      verseEnd: undefined,
    })
    expect(parseReference('kis 2', idBooks)).toEqual({
      bookId: 'ACT',
      chapter: 2,
      verseStart: undefined,
      verseEnd: undefined,
    })
  })

  test('tolerates trailing separator while typing', () => {
    expect(parseReference('yoh 3:', idBooks)).toEqual({
      bookId: 'JHN',
      chapter: 3,
      verseStart: undefined,
      verseEnd: undefined,
    })
    expect(parseReference('yoh 3:16-', idBooks)).toEqual({
      bookId: 'JHN',
      chapter: 3,
      verseStart: 16,
      verseEnd: undefined,
    })
  })

  test('rejects out-of-range chapters', () => {
    expect(parseReference('yoh 99:1', idBooks)).toBeNull()
    expect(parseReference('yoh 0:1', idBooks)).toBeNull()
  })
})

describe('parseReferencePreview', () => {
  test('returns book suggestions before any chapter number is typed', () => {
    const preview = parseReferencePreview('kis', idBooks)
    expect(preview.reference).toBeNull()
    expect(preview.bookMatches[0]?.id).toBe('ACT')
  })

  test('returns parsed reference for chapter/verse input', () => {
    const preview = parseReferencePreview('yoh 3:1', idBooks)
    expect(preview.reference).toEqual({
      bookId: 'JHN',
      chapter: 3,
      verseStart: 1,
      verseEnd: undefined,
    })
    expect(preview.bookMatches[0]?.id).toBe('JHN')
  })
})
