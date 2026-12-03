// Translate a Python `re` pattern source into an equivalent JS `u`-flag source.
// Python str patterns are Unicode-aware (\b, \w, \d); JS is ASCII-only without `u`, and `u`
// rejects identity escapes such as `\-` or `\ ` that re.escape emits.
const W = '\\p{L}\\p{N}_'
const BOUNDARY = `(?:(?<=[${W}])(?![${W}])|(?<![${W}])(?=[${W}]))`
const NOT_BOUNDARY = `(?:(?<=[${W}])(?=[${W}])|(?<![${W}])(?![${W}]))`
const SYNTAX = '^$\\.*+?()[]{}|/'

export function pyToJsRegexSource(src: string): string {
  let out = ''
  let inClass = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i] as string
    if (c === '[' && !inClass) {
      inClass = true
      out += c
      if (src[i + 1] === '^') out += src[++i]
      // A leading `]` is a literal in Python.
      if (src[i + 1] === ']') out += `\\${src[++i]}`
      continue
    }
    if (c === ']' && inClass) inClass = false
    if (c === '(' && !inClass && src.startsWith('(?P', i)) {
      // Python named groups: (?P<name>...) -> (?<name>...), (?P=name) -> \k<name>
      const ref = /^\(\?P=(\w+)\)/.exec(src.slice(i))
      if (ref) {
        out += `\\k<${ref[1]}>`
        i += ref[0].length - 1
        continue
      }
      if (src[i + 3] === '<') {
        out += '(?'
        i += 2
        continue
      }
    }
    if (c !== '\\') {
      out += c
      continue
    }
    const n = src[++i]
    if (n === undefined) throw new Error('trailing backslash')
    if (n === 'w') out += inClass ? W : `[${W}]`
    else if (n === 'd') out += '\\p{Nd}'
    else if (n === 'A' || n === 'Z') {
      // No `m` flag is used, so ^ and $ anchor to the whole input like Python's \A and \Z.
      if (inClass) throw new Error(`\\${n} inside a class is not supported`)
      out += n === 'A' ? '^' : '$'
    } else if (n === 'W' || n === 'D' || n === 'B') {
      if (inClass) throw new Error(`\\${n} inside a class is not supported`)
      out += n === 'W' ? `[^${W}]` : n === 'D' ? '\\P{Nd}' : NOT_BOUNDARY
    } else if (n === 'b') {
      if (inClass) out += '\\x08'
      else out += BOUNDARY
    } else if (/[A-Za-z0-9]/.test(n)) out += `\\${n}`
    else if (SYNTAX.includes(n) || (inClass && n === '-')) out += `\\${n}`
    else out += n // identity escape of a non-syntax char -> literal
  }
  return out
}
