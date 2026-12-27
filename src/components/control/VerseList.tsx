import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BookMarked, BookOpen, ChevronLeft, ChevronRight, FileUp, ListPlus, Play, X, Loader2 } from 'lucide-react'
import clsx from 'clsx'
import { useAppStore } from '../../store/useAppStore'
import { Button } from '../ui/controls'
import { SideloadDialog } from './SideloadDialog'
import type { SearchResult } from '../../types/bible'

/**
 * Centre column: the chapter being read, or search results when a query is
 * active. Selecting verses here is what feeds Go Live and the service order.
 */
export function VerseList() {
  const searchQuery = useAppStore((s) => s.searchQuery)
  const searchResults = useAppStore((s) => s.searchResults)
  const searching = useAppStore((s) => s.searching)
  const activeTranslationId = useAppStore((s) => s.activeTranslationId)

  const showingSearch = searchQuery.trim().length >= 2

  return (
    <main className="flex-1 min-w-0 flex flex-col bg-ink-950">
      {!activeTranslationId ? (
        <NoTranslationInstalled />
      ) : showingSearch ? (
        <SearchResults results={searchResults} loading={searching} />
      ) : (
        <ChapterReader />
      )}
    </main>
  )
}

/**
 * Shown before the first pack is installed. A blank reader would read as a bug,
 * so say plainly what is missing and where to fix it.
 */
function NoTranslationInstalled() {
  const setPanelTab = useAppStore((s) => s.setPanelTab)
  const isDesktop = useAppStore((s) => s.isDesktop)
  const [sideloadOpen, setSideloadOpen] = useState(false)

  return (
    <div className="flex-1 grid place-items-center px-8 text-center">
      <div className="max-w-[420px]">
        <BookMarked size={28} className="mx-auto text-ink-600 mb-4" />
        <h2 className="text-sm font-semibold text-white">Belum ada Alkitab terpasang</h2>
        <p className="mt-2 text-[12px] leading-relaxed text-ink-400">
          Pilih terjemahan gratis resmi dari katalog atau pasang berkas Alkitab lokal Anda sendiri.
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Button variant="brand" onClick={() => setPanelTab('library')}>
            <BookMarked size={13} /> Pilih Alkitab Gratis (Indonesia / KJV)
          </Button>
          {isDesktop && (
            <Button variant="solid" onClick={() => setSideloadOpen(true)}>
              <FileUp size={13} /> Pasang Berkas TB Lokal (Sideload)
            </Button>
          )}
        </div>
      </div>

      {isDesktop && sideloadOpen && (
        <SideloadDialog initialPreset="tb" onClose={() => setSideloadOpen(false)} />
      )}
    </div>
  )
}

function ChapterReader() {
  const books = useAppStore((s) => s.books)
  const activeBookId = useAppStore((s) => s.activeBookId)
  const activeChapter = useAppStore((s) => s.activeChapter)
  const verses = useAppStore((s) => s.chapterVerses)
  const loading = useAppStore((s) => s.loadingChapter)
  const selection = useAppStore((s) => s.selection)
  const scrollToVerse = useAppStore((s) => s.scrollToVerse)
  const clearScrollToVerse = useAppStore((s) => s.clearScrollToVerse)
  const liveVerses = useAppStore((s) => s.liveVerses)
  const mode = useAppStore((s) => s.mode)
  const toggleVerse = useAppStore((s) => s.toggleVerse)
  const goLive = useAppStore((s) => s.goLive)
  const stepChapter = useAppStore((s) => s.stepChapter)
  const addToPlaylist = useAppStore((s) => s.addToPlaylist)
  const clearSelection = useAppStore((s) => s.clearSelection)

  const verseRefs = useRef<Record<number, HTMLLIElement | null>>({})

  useEffect(() => {
    if (loading || scrollToVerse == null) return
    const target = verseRefs.current[scrollToVerse]
    if (target) {
      target.scrollIntoView({ block: 'center', behavior: 'smooth' })
      clearScrollToVerse()
    }
  }, [loading, scrollToVerse, verses, clearScrollToVerse])

  const book = books.find((b) => b.id === activeBookId)
  const liveNumbers = new Set(mode === 'live' ? liveVerses.map((v) => v.verse) : [])

  return (
    <>
      <div className="h-11 shrink-0 flex items-center gap-2 px-3 border-b border-ink-800">
        <Button size="sm" variant="ghost" onClick={() => stepChapter(-1)} title="Pasal sebelumnya">
          <ChevronLeft size={14} />
        </Button>
        <h2 className="text-sm font-semibold tracking-tight">
          {book?.name} {activeChapter}
        </h2>
        <Button size="sm" variant="ghost" onClick={() => stepChapter(1)} title="Pasal berikutnya">
          <ChevronRight size={14} />
        </Button>

        <div className="flex-1" />

        {selection.length > 0 && (
          <>
            <span className="text-[11px] text-ink-400 tabular-nums">
              {selection.length} ayat dipilih
            </span>
            <Button size="sm" variant="ghost" onClick={clearSelection} title="Batal pilih">
              <X size={13} />
            </Button>
            <Button size="sm" variant="solid" onClick={() => addToPlaylist()}>
              <ListPlus size={13} /> Antrian
            </Button>
            <Button size="sm" variant="brand" onClick={() => goLive()}>
              <Play size={12} /> Tayangkan
            </Button>
          </>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="h-full grid place-items-center text-ink-400">
            <Loader2 size={18} className="animate-spin" />
          </div>
        ) : (
          <ol className="p-2">
            {verses.map((v) => {
              const selected = selection.includes(v.verse)
              const live = liveNumbers.has(v.verse)
              return (
                <li
                  key={v.verse}
                  ref={(el) => {
                    verseRefs.current[v.verse] = el
                  }}
                >
                  <button
                    onClick={(e) => toggleVerse(v.verse, e.shiftKey)}
                    onDoubleClick={() => goLive([v])}
                    className={clsx(
                      'w-full text-left flex gap-3 rounded-lg px-3 py-2 transition-colors group',
                      selected ? 'bg-brand-500/12' : 'hover:bg-ink-900',
                    )}
                  >
                    <span
                      className={clsx(
                        'shrink-0 w-6 text-right text-[11px] tabular-nums pt-[3px] font-medium',
                        live ? 'text-red-400' : selected ? 'text-brand-400' : 'text-ink-400',
                      )}
                    >
                      {v.verse}
                    </span>
                    <span
                      className={clsx(
                        'text-[13px] leading-relaxed',
                        selected ? 'text-white' : 'text-ink-300 group-hover:text-white',
                      )}
                    >
                      {v.text}
                    </span>
                    {live && (
                      <span className="shrink-0 self-start mt-[3px] text-[8px] font-bold uppercase tracking-wider text-red-400 border border-red-400/40 rounded px-1 py-px">
                        Live
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ol>
        )}
      </div>

      <div className="h-8 shrink-0 flex items-center px-3 border-t border-ink-800 text-[10px] text-ink-400 gap-4">
        <span>Klik = pilih</span>
        <span>Shift+klik = pilih rentang</span>
        <span>Klik dua kali = langsung tayang</span>
      </div>
    </>
  )
}

function SearchResults({ results, loading }: { results: SearchResult[]; loading: boolean }) {
  const searchQuery = useAppStore((s) => s.searchQuery)
  const searchBookMatches = useAppStore((s) => s.searchBookMatches)
  const searchReference = useAppStore((s) => s.searchReference)
  const searchReferencePreview = useAppStore((s) => s.searchReferencePreview)
  const books = useAppStore((s) => s.books)
  const isDesktop = useAppStore((s) => s.isDesktop)
  const goLive = useAppStore((s) => s.goLive)
  const openChapter = useAppStore((s) => s.openChapter)
  const clearSearch = useAppStore((s) => s.clearSearch)

  const refBook = searchReference ? books.find((b) => b.id === searchReference.bookId) : undefined
  const refLabel =
    refBook && searchReference
      ? `${refBook.name} ${searchReference.chapter}${
          searchReference.verseStart != null
            ? `:${searchReference.verseStart}${
                searchReference.verseEnd && searchReference.verseEnd > searchReference.verseStart
                  ? `-${searchReference.verseEnd}`
                  : ''
              }`
            : ''
        }`
      : null

  const hasAny =
    searchBookMatches.length > 0 || searchReferencePreview.length > 0 || results.length > 0

  return (
    <>
      <div className="h-11 shrink-0 flex items-center gap-2 px-3 border-b border-ink-800">
        <h2 className="text-sm font-semibold tracking-tight">
          {refLabel ? `Referensi · ${refLabel}` : 'Hasil pencarian'}
          <span className="ml-2 text-[11px] font-normal text-ink-400 tabular-nums">
            {loading
              ? '…'
              : refLabel
                ? `${searchReferencePreview.length} ayat`
                : `${results.length} ayat`}
          </span>
        </h2>
        <div className="flex-1" />
        {refLabel && searchReferencePreview.length > 0 && (
          <Button size="sm" variant="brand" onClick={() => goLive(searchReferencePreview)}>
            <Play size={12} /> Tayangkan
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={clearSearch}>
          <X size={13} /> Tutup
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {searchBookMatches.length > 0 && !refLabel && (
          <section className="px-2 pt-2 pb-1 border-b border-ink-800/80">
            <div className="px-2 pb-1.5 text-[10px] font-medium uppercase tracking-wider text-ink-400">
              Kitab Cocok
            </div>
            <div className="flex flex-wrap gap-1.5 px-1 pb-1.5">
              {searchBookMatches.map((book) => (
                <button
                  key={book.id}
                  onClick={() => {
                    clearSearch()
                    void openChapter(book.id, 1)
                  }}
                  className="flex items-center gap-2 rounded-lg border border-ink-700 bg-ink-900 hover:border-brand-500/70 hover:bg-ink-850 px-3 py-1.5 text-left transition-colors cursor-pointer"
                >
                  <BookOpen size={13} className="text-brand-400 shrink-0" />
                  <span className="text-xs font-medium text-white">{book.name}</span>
                  <span className="text-[10px] text-ink-400 tabular-nums">
                    {book.chapterCount} pasal
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {refLabel ? (
          loading && searchReferencePreview.length === 0 ? (
            <div className="h-40 grid place-items-center text-ink-400">
              <Loader2 size={18} className="animate-spin" />
            </div>
          ) : searchReferencePreview.length === 0 ? (
            <div className="h-40 grid place-items-center px-8 text-center">
              <p className="text-sm text-ink-300">
                Ayat tidak ditemukan di {refLabel}.
              </p>
            </div>
          ) : (
            <ol className="p-2 space-y-0.5">
              {searchReferencePreview.map((v) => (
                <li key={`${v.bookId}-${v.chapter}-${v.verse}`}>
                  <button
                    onClick={() => {
                      clearSearch()
                      void openChapter(v.bookId, v.chapter, v.verse)
                    }}
                    onDoubleClick={() => goLive([v])}
                    className="w-full text-left flex gap-3 rounded-lg px-3 py-2 hover:bg-ink-900 transition-colors group cursor-pointer"
                  >
                    <span className="shrink-0 w-6 text-right text-[11px] tabular-nums pt-[3px] font-medium text-brand-400">
                      {v.verse}
                    </span>
                    <span className="text-[13px] leading-relaxed text-ink-200 group-hover:text-white">
                      {v.text}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )
        ) : loading && results.length === 0 ? (
          <div className="h-40 grid place-items-center text-ink-400">
            <Loader2 size={18} className="animate-spin" />
          </div>
        ) : !hasAny ? (
          <div className="h-full grid place-items-center px-8 text-center">
            <div>
              <p className="text-sm text-ink-300">Tidak ada hasil untuk "{searchQuery.trim()}"</p>
              <p className="mt-1.5 text-[11px] text-ink-400 max-w-[360px]">
                {isDesktop
                  ? 'Coba ketik sebagian kata (mis. kas), nama atau singkatan kitab (mis. kis, kpr), atau referensi (mis. yoh 3:16).'
                  : 'Data contoh baru mencakup beberapa pasal. Pasang Bible pack lengkap lewat tab Alkitab untuk mencari seluruh isi Alkitab.'}
              </p>
            </div>
          </div>
        ) : results.length > 0 ? (
          <section>
            {searchBookMatches.length > 0 && (
              <div className="px-4 pt-2.5 pb-1 text-[10px] font-medium uppercase tracking-wider text-ink-400">
                Cocok di Isi Ayat
              </div>
            )}
            <ol className="p-2 space-y-0.5">
              {results.map((r) => (
                <li key={`${r.bookId}-${r.chapter}-${r.verse}`}>
                  <button
                    onClick={() => {
                      clearSearch()
                      void openChapter(r.bookId, r.chapter, r.verse)
                    }}
                    onDoubleClick={() => goLive([r])}
                    className="w-full text-left rounded-lg px-3 py-2 hover:bg-ink-900 transition-colors group cursor-pointer"
                  >
                    <div className="text-[10px] font-medium text-brand-400 mb-0.5">
                      {r.bookName} {r.chapter}:{r.verse}
                    </div>
                    <p className="text-[13px] leading-relaxed text-ink-300 group-hover:text-white">
                      <Highlighted text={r.text} ranges={r.highlights} />
                    </p>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </div>

      <div className="h-8 shrink-0 flex items-center px-3 border-t border-ink-800 text-[10px] text-ink-400 gap-4">
        <span>Enter / klik = buka &amp; sorot</span>
        <span>Shift+Enter / klik dua kali = langsung tayang</span>
        <span>Ctrl+F = fokus cari</span>
      </div>
    </>
  )
}

function Highlighted({ text, ranges }: { text: string; ranges: Array<[number, number]> }) {
  if (ranges.length === 0) return <>{text}</>
  const nodes: ReactNode[] = []
  let cursor = 0
  for (const [start, end] of ranges) {
    if (start < cursor) continue
    if (start > cursor) nodes.push(text.slice(cursor, start))
    nodes.push(
      <mark key={`${start}-${end}`} className="bg-brand-500/30 text-brand-400 rounded-sm px-0.5">
        {text.slice(start, end)}
      </mark>,
    )
    cursor = end
  }
  if (cursor < text.length) nodes.push(text.slice(cursor))
  return <>{nodes}</>
}
