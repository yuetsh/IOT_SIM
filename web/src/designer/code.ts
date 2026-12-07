// 窗体代码文件（如 Form1.cs）的修改：双击控件或事件时，插入事件处理方法，并返回光标应放的行号。

export interface HandlerResult {
  code: string
  /** 方法体内空行的行号（从 1 开始），编辑器跳到这里 */
  line: number
}

/** 方法已经存在时只返回它的位置；否则插在窗体类的最后，格式与 VS 一致 */
export function ensureHandler(code: string, className: string, handler: string, args: string): HandlerResult {
  const existing = findHandler(code, handler)
  if (existing >= 0) return { code, line: lineOf(code, existing) + 2 }

  const eol = code.includes('\r\n') ? '\r\n' : '\n'
  const close = classClosingBrace(code, className)
  if (close < 0) throw new Error(`在代码文件中找不到类 ${className}`)
  const lineStart = code.lastIndexOf('\n', close) + 1
  const classIndent = /^[ \t]*/.exec(code.slice(lineStart))![0]
  const indent = `${classIndent}    `
  // 类里已有成员时，与上一个成员之间空一行
  const before = code.slice(0, lineStart)
  const hasMembers = !/\{\s*$/.test(before)
  // 方法体的空行带好缩进（和 VS 一样），光标跳过去就在缩进后面，学生的代码不会顶格写
  const body = `${indent}    `
  const method = [...(hasMembers ? [''] : []), `${indent}private void ${handler}(object sender, ${args} e)`, `${indent}{`, body, `${indent}}`].join(eol)
  const next = `${before}${method}${eol}${code.slice(lineStart)}`
  return { code: next, line: lineOf(next, before.length) + (hasMembers ? 3 : 2) }
}

/** 代码里 void handler( 方法声明的位置，没有返回 -1；注释掉的、字符串里的不算 */
export function findHandler(code: string, handler: string): number {
  return new RegExp(`void\\s+${handler}\\s*\\(`).exec(blankLiterals(code))?.index ?? -1
}

/** 注释、字符串和字符换成等长的空格（换行保留），位置和行号不变 */
function blankLiterals(code: string): string {
  let out = ''
  let i = 0
  while (i < code.length) {
    const skipped = skipLiteral(code, i)
    if (skipped < 0) {
      out += code[i++]
      continue
    }
    out += code.slice(i, skipped).replace(/[^\n]/g, ' ')
    i = skipped
  }
  return out
}

function lineOf(text: string, index: number) {
  let line = 1
  for (let i = 0; i < index; i++) if (text[i] === '\n') line++
  return line
}

/** 找到 class className 的类体结束 "}" 的位置（跳过字符串、字符和注释） */
export function classClosingBrace(code: string, className: string): number {
  const decl = new RegExp(`(?<![\\p{L}\\p{N}_])class\\s+${className}(?![\\p{L}\\p{N}_])`, 'u').exec(code)
  if (!decl) return -1
  let i = code.indexOf('{', decl.index)
  if (i < 0) return -1
  let depth = 0
  while (i < code.length) {
    const skipped = skipLiteral(code, i)
    if (skipped >= 0) {
      i = skipped
      continue
    }
    if (code[i] === '{') depth++
    else if (code[i] === '}' && --depth === 0) return i
    i++
  }
  return -1
}

/** i 处是注释、字符串或字符时返回它结束后的位置，否则返回 -1 */
function skipLiteral(code: string, i: number): number {
  const c = code[i]
  if (code.startsWith('//', i)) {
    const end = code.indexOf('\n', i)
    return end < 0 ? code.length : end
  }
  if (code.startsWith('/*', i)) {
    const end = code.indexOf('*/', i + 2)
    return end < 0 ? code.length : end + 2
  }
  if (c === '@' && code[i + 1] === '"') {
    i += 2
    while (i < code.length && !(code[i] === '"' && code[i + 1] !== '"')) i += code[i] === '"' ? 2 : 1
    return i + 1
  }
  if (c === '"' || c === "'") {
    i++
    while (i < code.length && code[i] !== c && code[i] !== '\n') i += code[i] === '\\' ? 2 : 1
    return i + 1
  }
  return -1
}

/** 把代码里的标识符 from 换成 to（整词，跳过字符串、字符和注释）：Form1_Load、"Form1" 都不动 */
export function renameIdentifier(code: string, from: string, to: string): string {
  const word = new RegExp(`(?<![\\p{L}\\p{N}_@])${from}(?![\\p{L}\\p{N}_])`, 'gu')
  let out = ''
  let start = 0
  let i = 0
  while (i < code.length) {
    const skipped = skipLiteral(code, i)
    if (skipped < 0) {
      i++
      continue
    }
    out += code.slice(start, i).replace(word, to) + code.slice(i, skipped)
    start = i = skipped
  }
  return out + code.slice(start).replace(word, to)
}

/** 删掉事件处理方法后 Designer.cs 里留下的绑定，编译时报 CS1061：“Form1”未包含“button1_DoubleClick”的定义 */
export function isDanglingEvent(d: { code: string; file: string }): boolean {
  return d.code === 'CS1061' && d.file.endsWith('.Designer.cs')
}

/** Designer.cs 的第 line 行（从 1 开始）是事件绑定（this.x.Event += new D(this.handler);）时去掉这一行；不是返回 null */
export function removeEventBinding(designer: string, line: number): { text: string; handler: string } | null {
  const lines = designer.split('\n')
  const m = /^\s*this\.(?:[\p{L}\p{N}_]+\.)?[\p{L}\p{N}_]+\s*\+=\s*new\s+[\p{L}\p{N}_.]+\s*\(\s*this\.([\p{L}\p{N}_]+)\s*\)\s*;\s*$/u.exec(lines[line - 1] ?? '')
  if (!m) return null
  lines.splice(line - 1, 1)
  return { text: lines.join('\n'), handler: m[1] }
}
