/**
 * The old site turned blank lines into paragraphs and single line breaks into <br> when it displayed a body
 * (its "convert line breaks" text filter). Bodies were imported as stored, so the same step runs here for
 * imported content. This is a port of that filter.
 */
const BLOCK = '(?:table|thead|tfoot|caption|col|colgroup|tbody|tr|td|th|div|dl|dd|dt|ul|ol|li|pre|select|option|form|map|area|blockquote|address|math|input|p|h[1-6]|fieldset|legend|hr|article|aside|details|figcaption|figure|footer|header|hgroup|menu|nav|section|summary)'

/** Old pages whose text format did not convert line breaks (raw HTML or code formats). */
const RAW = new Set<number>([5907,8081,9791,12741,24131,28471,44956,47615,47772,47799,47942,47943,47945,47951,48117,48118,48132,48142,48151,48155,48171,48177,48184,48192,48198,48289,48290,48296,48339,48360,48361,48374,48378,48383,48384,48394,48395,48399,48421,48455,48456,48477,48497,48499,48515,48537,48569,48575,48576,48583,48584,48647,48789,48790,48791,48792,48793,48801,48802,48808,48810,48811,48812,48813,48814,48823,48825,48826,48827,48836,48837,48844,48845,48848,48917,48946,48951,48952,48953,49182,49202,49207,49210,49214,49218,49219,49220,49221,49222,49241,49265,49271,49276,49277,49278,49279,49288,49318,49321,49359,49387,49534,49553,49554,49626,49683,49696,50249,50254,50255,50279,50280,50440,50517,50604,50605,50606,50607,50712,51321,52238,52283,53305,53881])

export function autop(text: string): string {
  const parts = text.replace(/\r\n?/g, '\n').split(/(<!--[\s\S]*?-->|<\/?(?:pre|script|style|object|iframe|!--)[^>]*>)/i)
  let ignore = false
  let ignoreTag = ''
  let out = ''
  parts.forEach((part, i) => {
    let chunk = part
    if (i % 2) {
      if (!chunk.startsWith('<!--')) {
        const open = chunk[1] !== '/'
        const tag = chunk.slice(open ? 1 : 2).split(/[ >]/)[0].toLowerCase()
        if (!ignore) { if (open) { ignore = true; ignoreTag = tag } }
        else if (!open && ignoreTag === tag) { ignore = false; ignoreTag = '' }
      }
    } else if (!ignore) {
      chunk = chunk.replace(/\n*$/, '') + '\n\n'
      chunk = chunk.replace(/<br \/>\s*<br \/>/g, '\n\n')
      chunk = chunk.replace(new RegExp('(<' + BLOCK + '[^>]*>)', 'g'), '\n$1')
      chunk = chunk.replace(new RegExp('(</' + BLOCK + '>)', 'g'), '$1\n\n')
      chunk = chunk.replace(/\n\n+/g, '\n\n')
      chunk = chunk.replace(/^\n|\n\s*\n$/g, '')
      chunk = '<p>' + chunk.replace(/\n\s*\n\n?(.)/g, '</p>\n<p>$1') + '</p>\n'
      chunk = chunk.replace(/<p>(<li.+?)<\/p>/g, '$1')
      chunk = chunk.replace(/<p><blockquote([^>]*)>/gi, '<blockquote$1><p>')
      chunk = chunk.split('</blockquote></p>').join('</p></blockquote>')
      chunk = chunk.replace(/<p>\s*<\/p>\n?/g, '')
      chunk = chunk.replace(new RegExp('<p>\\s*(</?' + BLOCK + '[^>]*>)', 'g'), '$1')
      chunk = chunk.replace(new RegExp('(</?' + BLOCK + '[^>]*>)\\s*</p>', 'g'), '$1')
      chunk = chunk.replace(/(?<!<br \/>)\s*\n/g, '<br />\n')
      chunk = chunk.replace(new RegExp('(</?' + BLOCK + '[^>]*>)\\s*<br />', 'g'), '$1')
      chunk = chunk.replace(/<br \/>(\s*<\/?(?:p|li|div|th|pre|td|ul|ol)>)/g, '$1')
    }
    out += chunk
  })
  return out
}

/** Body of an imported document, with line breaks converted the way the old site showed it. */
export const legacyBody = (html?: string | null, legacyNid?: number | null) => (!html ? '' : legacyNid && !RAW.has(Number(legacyNid)) && html.includes('\n') ? autop(html) : html)

/** Text fields other than bodies (bios, category descriptions) always went through the line-break filter on the old site. */
export const autopHtml = (html?: string | null) => (!html ? '' : /\n/.test(html.trim()) ? autop(html) : html)
