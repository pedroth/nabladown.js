// src/Monads.js
function success(x) {
  return {
    isSuccess: () => true,
    filter: (p) => {
      if (p(x))
        return success(x);
      return fail();
    },
    map: (f) => {
      try {
        return success(f(x));
      } catch (e) {
        return fail(x);
      }
    },
    failBind: () => success(x),
    orCatch: () => x
  };
}
function fail(x) {
  const monad = {};
  monad.isSuccess = () => false;
  monad.filter = () => monad;
  monad.map = () => monad;
  monad.failBind = (f) => f(x);
  monad.orCatch = (lazyError) => lazyError(x);
  return monad;
}
function left(x) {
  return {
    mapLeft: (f) => left(f(x)),
    mapRight: () => left(x),
    actual: () => x
  };
}
function right(x) {
  return {
    mapLeft: () => right(x),
    mapRight: (f) => right(f(x)),
    actual: () => x
  };
}
function either(a, b) {
  if (a)
    return left(a);
  return right(b);
}
function some(x) {
  return {
    map: (f) => maybe(f(x)),
    orElse: () => x
  };
}
function none() {
  return { map: () => none(), orElse: (f) => f() };
}
function maybe(x) {
  if (x) {
    return some(x);
  }
  return none(x);
}

// src/buildDom.js
var SVG_URL = "http://www.w3.org/2000/svg";
var SVG_TAGS = [
  "svg",
  "g",
  "circle",
  "ellipse",
  "line",
  "path",
  "polygon",
  "polyline",
  "rect"
];
function buildDom(nodeType) {
  const domNode = {};
  let type = nodeType;
  const attrs = {};
  const events = [];
  let children = [];
  const lazyActions = [];
  let innerHtml = "";
  let innerText = "";
  let ref = null;
  domNode.setType = (newType) => {
    type = newType;
    return domNode;
  };
  domNode.appendChild = (...nodes) => {
    nodes.forEach((node) => children.push(node));
    return domNode;
  };
  domNode.insertChild = (index, ...nodes) => {
    if (index < 0) {
      throw new Error("Index cannot be negative");
    }
    if (index >= 0 && index < children.length) {
      children.splice(index, 0, ...nodes);
      return domNode;
    }
    let i = children.length;
    while (i < index - 1) {
      children.push(null);
      i++;
    }
    domNode.appendChild(...nodes);
    return domNode;
  };
  domNode.appendChildFirst = (...nodes) => {
    children = nodes.concat(children);
    return domNode;
  };
  domNode.inner = (content) => {
    innerHtml = content;
    return domNode;
  };
  domNode.innerText = (content) => {
    innerText = content;
    return domNode;
  };
  domNode.attr = (attribute, value) => {
    attrs[attribute] = value;
    return domNode;
  };
  domNode.style = (value) => {
    return domNode.attr("style", value);
  };
  domNode.event = (eventType, lambda) => {
    events.push({ eventType, lambda });
    return domNode;
  };
  domNode.lazy = (lazyAction) => {
    lazyActions.push(lazyAction);
    return domNode;
  };
  domNode.build = () => {
    if (typeof window === "undefined")
      return domNode.toString();
    const dom = SVG_TAGS.includes(type) ? document.createElementNS(SVG_URL, type) : document.createElement(type);
    Object.entries(attrs).forEach(([attr, value]) => dom.setAttribute(attr, value));
    events.forEach((event) => dom.addEventListener(event.eventType, event.lambda));
    innerHtml ? dom.innerHTML = innerHtml : dom.innerText = innerText;
    if (children.length > 0) {
      children.forEach((child) => {
        if (child == null || child.isEmpty())
          return;
        dom.appendChild(child.build());
      });
    }
    lazyActions.forEach((lazyAction) => lazyAction(dom));
    ref = dom;
    return dom;
  };
  domNode.toString = (options = {}) => {
    const { isFormatted = false, n = 0 } = options;
    const domArray = [];
    domArray.push(...startTagToString({ nodeType: type, attrs, isFormatted }));
    domArray.push(...childrenToString({
      n,
      children,
      isFormatted,
      innerHtml: innerHtml ? innerHtml : innerText,
      nodeType: type
    }));
    domArray.push(...endTagToString({ nodeType: type, isFormatted, n }));
    const result = domArray.join("");
    return result;
  };
  domNode.isEmpty = () => !type && children.length === 0 && Object.values(attrs).length === 0 && events.length === 0 && innerHtml === "" && innerText === "";
  domNode.getChildren = () => children;
  domNode.getInner = () => innerHtml;
  domNode.getAttrs = () => attrs;
  domNode.getEvents = () => events;
  domNode.getLazyActions = () => lazyActions;
  domNode.getType = () => type;
  domNode.getRef = () => (f) => f(maybe(ref));
  domNode.log = () => {
    return `
            type: ${type},
            children: ${children.map((c) => c.getType()).join()}
            attrs: ${Object.values(attrs).join()}
            hasEvents: ${events.length > 0}
            innerHtml: ${innerHtml}
            innerText: ${innerText}
        `;
  };
  return domNode;
}
function childrenToString({
  n,
  children,
  innerHtml,
  isFormatted,
  nodeType
}) {
  const result = [];
  const verbatim = isFormatted && VERBATIM_TAGS.has(nodeType);
  const indentation = Array(n + 1).fill("  ").join("");
  if (children.length > 0) {
    result.push(...children.filter((child) => child && !child.isEmpty()).map((child) => {
      return `${isFormatted && !verbatim ? indentation : ""}${child.toString({ isFormatted, n: n + 1 })}${isFormatted && !verbatim ? `
` : ""}`;
    }));
  } else {
    result.push(innerHtml);
    if (isFormatted && !verbatim)
      result.push(`
`);
  }
  return result;
}
var VERBATIM_TAGS = new Set(["code", "script", "style", "pre", "textarea"]);
function startTagToString({ nodeType, attrs, isFormatted }) {
  const result = [];
  if (!nodeType)
    return "";
  result.push(`<${nodeType}`);
  result.push(...Object.entries(attrs).map(([attr, value]) => ` ${attr}="${value}" `));
  result.push(`>`);
  if (isFormatted && !VERBATIM_TAGS.has(nodeType))
    result.push(`
`);
  return result;
}
function endTagToString({ nodeType, isFormatted, n }) {
  if (!nodeType)
    return "";
  const indentation = Array(n).fill("  ").join("");
  const result = [];
  if (isFormatted && !VERBATIM_TAGS.has(nodeType))
    result.push(indentation);
  result.push(`</${nodeType}>`);
  return result;
}

// src/Utils.js
import { readFileSync } from "fs";
function pair(a, b) {
  return { left: a, right: b };
}
function stream(stringOrArray, index = 0) {
  const array = stringOrArray;
  const size = array.length;
  const ans = {};
  ans.head = () => array[index];
  ans.tail = () => stream(array, index + 1);
  ans.take = (n) => stream(array, index + n);
  ans.isEmpty = () => index >= size;
  ans.toString = () => {
    const acc = [];
    for (let i = index;i < size; i++) {
      const s = array[i];
      acc.push(typeof s === "string" ? s : JSON.stringify(s));
    }
    return acc.join("");
  };
  ans.filter = (predicate) => {
    const acc = [];
    for (let i = index;i < size; i++) {
      if (predicate(array[i])) {
        acc.push(array[i]);
      }
    }
    return stream(acc);
  };
  ans.map = (lambda) => {
    const acc = [];
    for (let i = index;i < size; i++) {
      acc.push(lambda(array[i]));
    }
    return acc;
  };
  ans.array = () => array.slice(index);
  ans.log = () => {
    for (let i = index;i < size; i++) {
      console.log(array[i]);
    }
  };
  return ans;
}
function eatNSymbol(n, symbolPredicate) {
  return function(stream) {
    if (n === 0)
      return stream;
    if (symbolPredicate(stream)) {
      return eatNSymbol(n - 1, symbolPredicate)(stream.tail());
    }
    throw new Error(`Caught error while eating ${n} symbols`);
  };
}
function eatSpaces(tokenStream) {
  return eatSymbolsWhile(tokenStream, (s) => s.type === " ");
}
function eatSpacesTabsAndNewLines(tokenStream) {
  return eatSymbolsWhile(tokenStream, (s) => s.type === " " || s.type === "\t" || s.type === `
`);
}
function eatSymbolsWhile(tokenStream, predicate) {
  let s = tokenStream;
  while (!s.isEmpty()) {
    if (!predicate(s.head()))
      break;
    s = s.tail();
  }
  return s;
}
function or(...rules) {
  let accError = null;
  for (let i = 0;i < rules.length; i++) {
    try {
      return rules[i]();
    } catch (error) {
      accError = error;
    }
  }
  throw accError;
}
function returnOne(listOfPredicates, lazyDefaultValue = createDefaultEl) {
  return (input) => {
    for (let i = 0;i < listOfPredicates.length; i++) {
      if (listOfPredicates[i].predicate(input))
        return listOfPredicates[i].value(input);
    }
    return lazyDefaultValue(input);
  };
}
function evalScriptTagOld(scriptTag) {
  const globalEval = eval;
  const srcUrl = scriptTag?.attributes["src"]?.textContent;
  if (srcUrl) {
    return fetch(srcUrl).then((code) => code.text()).then((code) => {
      globalEval(code);
    });
  } else {
    return new Promise((re) => {
      globalEval(scriptTag.textContent);
      re(true);
    });
  }
}
function evalScriptTag(scriptTag) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    const type = scriptTag?.attributes["type"]?.textContent;
    if (type)
      s.type = type;
    const srcUrl = scriptTag?.attributes["src"]?.textContent;
    if (srcUrl) {
      s.onload = resolve;
      s.onerror = reject;
      s.src = srcUrl;
    } else {
      s.textContent = scriptTag.textContent;
    }
    scriptTag.replaceWith(s);
    if (!srcUrl)
      resolve();
  });
}
async function runLazyAsyncInOrder(asyncLambdas) {
  const results = [];
  for (const asyncLambda of asyncLambdas) {
    try {
      const result = await asyncLambda();
      results.push({ status: "fulfilled", value: result });
    } catch (error) {
      console.error("Error in lazy async lambda:", error);
      results.push({ status: "rejected", reason: error });
    }
  }
  return results;
}
function createDefaultEl() {
  const defaultDiv = buildDom("div");
  defaultDiv.inner("This could be a bug!!");
  return defaultDiv;
}
function measureTime(lambda) {
  const t = performance.now();
  lambda();
  return 0.001 * (performance.now() - t);
}

class MultiMap {
  constructor() {
    this.map = {};
  }
  put(key, value) {
    if (!this.map[key])
      this.map[key] = [];
    this.map[key].push(value);
  }
  get(key) {
    const value = this.map[key];
    return value;
  }
}
function isAlpha(str) {
  const charCode = str.charCodeAt(0);
  return charCode >= 65 && charCode <= 90 || charCode >= 97 && charCode <= 122;
}
function isNumeric(str) {
  const charCode = str.charCodeAt(0);
  return charCode >= 48 && charCode <= 57;
}
function isAlphaNumeric(str) {
  return isAlpha(str) || isNumeric(str);
}
function innerHTMLToInnerText(innerHTML) {
  let innerText = innerHTML.replace(/<[^>]*>/g, "");
  const entities = {
    "&lt;": "<",
    "&gt;": ">",
    "&amp;": "&",
    "&quot;": '"',
    "&apos;": "'"
  };
  for (const entity in entities) {
    innerText = innerText.replace(new RegExp(entity, "g"), entities[entity]);
  }
  return innerText.replaceAll(`
`, "");
}
function fetchResource(resourceName) {
  return fetch(resourceName).then((data) => {
    if (!data.ok)
      throw new Error(`Resource ${resourceName}, not found`);
    return data;
  });
}
function readResource(resourceName) {
  return success(resourceName).map((url) => {
    return readFileSync(url, { encoding: "utf8" });
  });
}
function tryFetch(...urls) {
  if (urls.length === 0)
    return Promise.reject("Fetching null resource");
  const [url, ...rest] = urls;
  return fetchResource(url).catch(() => tryFetch(...rest));
}
function tryRead(...urls) {
  if (urls.length === 0)
    return fail("Reading null resource");
  const [url, ...rest] = urls;
  return readResource(url).failBind(() => tryRead(...rest));
}
function sanitizeText(text) {
  return text.replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// src/Lexer.js
var ERROR = new Error("Lex error");
var MACRO_IMPORT_SYMBOL = "::";
var CODE_SYMBOL = "```";
var ORDER_LIST_SYMBOL = "order_list";
var LINE_SEPARATOR_SYMBOL = "---";
var TEXT_SYMBOL = "text";
var tokenBuilder = () => {
  let _type, _text, _repeat = 1;
  const builder = {
    type: (t) => {
      _type = t;
      return builder;
    },
    text: (t) => {
      _text = t;
      return builder;
    },
    repeat: (r) => {
      _repeat = r;
      return builder;
    },
    build: () => ({ type: _type, text: _text, repeat: _repeat })
  };
  return builder;
};
function tokenSymbol(symbol) {
  const sym = [...symbol];
  return {
    symbol,
    lookahead: () => sym[0],
    parse: (stream) => {
      let s = stream;
      let i = 0;
      while (i < sym.length) {
        if (s.head() === sym[i]) {
          i++;
          s = s.tail();
          continue;
        }
        throw ERROR;
      }
      return pair(tokenBuilder().type(symbol).text(symbol).build(), s);
    }
  };
}
function tokenRepeat(symbol, repeat) {
  return {
    symbol,
    lookahead: () => symbol,
    parse: (stream) => {
      let n = repeat;
      let auxStream = stream;
      let textArray = [];
      while (auxStream.head() === symbol && n > 0) {
        n--;
        textArray.push(auxStream.head());
        auxStream = auxStream.tail();
      }
      const finalN = repeat - n;
      if (finalN > 0) {
        return pair(tokenBuilder().type(symbol).repeat(finalN).text(textArray.join("")).build(), auxStream);
      }
      throw ERROR;
    }
  };
}
function tokenOrderedList() {
  const orderedListParser = (stream) => {
    const char = stream.head();
    if (Number.isNaN(Number.parseInt(char))) {
      throw ERROR;
    }
    const nextStream = stream.tail();
    return or(() => {
      const { left: token, right: nextNextStream } = orderedListParser(nextStream);
      return pair(tokenBuilder().type(ORDER_LIST_SYMBOL).text(char + token.text).build(), nextNextStream);
    }, () => {
      const char2 = nextStream.head();
      if (char2 !== ".") {
        throw ERROR;
      }
      return pair(tokenBuilder().type(ORDER_LIST_SYMBOL).text(char + char2).build(), nextStream.tail());
    });
  };
  return {
    symbol: ORDER_LIST_SYMBOL,
    lookahead: () => [...Array(10)].map((_, i) => "" + i),
    parse: orderedListParser
  };
}
function orToken(...tokenParsers) {
  const orMap = new MultiMap;
  let defaultParsers = [];
  tokenParsers.forEach((parser) => {
    const lookAhead = parser.lookahead();
    const parse = parser.parse;
    if (!lookAhead) {
      defaultParsers.push(parse);
      return;
    }
    if (Array.isArray(lookAhead)) {
      lookAhead.forEach((lookahead) => {
        orMap.put(lookahead, parse);
      });
      return;
    }
    orMap.put(lookAhead, parse);
  });
  return (stream) => {
    const char = stream.head();
    const parsers = orMap.get(char) || [];
    return or(...parsers.map((parser) => () => parser(stream)), ...defaultParsers.map((parser) => () => parser(stream)));
  };
}
var TOKENS_PARSERS = [
  tokenRepeat("#", 6),
  tokenRepeat("$", 2),
  tokenSymbol("<!--"),
  tokenSymbol("-->"),
  tokenSymbol("*"),
  tokenSymbol("_"),
  tokenSymbol(MACRO_IMPORT_SYMBOL),
  tokenSymbol("["),
  tokenSymbol("]"),
  tokenSymbol("("),
  tokenSymbol(")"),
  tokenSymbol(LINE_SEPARATOR_SYMBOL),
  tokenSymbol("-"),
  tokenSymbol(CODE_SYMBOL),
  tokenSymbol("`"),
  tokenSymbol("^"),
  tokenSymbol(":"),
  tokenSymbol("!"),
  tokenSymbol(`
`),
  tokenSymbol("\t"),
  tokenSymbol(" "),
  tokenSymbol("</"),
  tokenSymbol("/>"),
  tokenSymbol("/"),
  tokenSymbol("<"),
  tokenSymbol(">"),
  tokenSymbol('"'),
  tokenSymbol("'"),
  tokenSymbol("="),
  tokenSymbol("+"),
  tokenSymbol("@"),
  tokenSymbol("{"),
  tokenSymbol("}"),
  tokenSymbol("http"),
  tokenOrderedList()
];
function tokenText() {
  const tokenParserLookAHeads = TOKENS_PARSERS.map(({ lookahead }) => lookahead()).map((lookAHeads) => Array.isArray(lookAHeads) ? lookAHeads : [lookAHeads]).flatMap((x) => x);
  return {
    symbol: TEXT_SYMBOL,
    lookahead: () => {},
    parse: (stream) => {
      let s = stream;
      const token = [];
      let isFirstChar = true;
      while (!s.isEmpty()) {
        const char = s.head();
        if (!isFirstChar && tokenParserLookAHeads.includes(char))
          break;
        token.push(char);
        s = s.tail();
        isFirstChar = false;
      }
      return pair(tokenBuilder().type(TEXT_SYMBOL).text(token.join("")).build(), s);
    }
  };
}
var TOKEN_PARSER_FINAL = orToken(...TOKENS_PARSERS, tokenText());
function tokenizer(charStream) {
  const tokenArray = [];
  let s = charStream;
  while (!s.isEmpty()) {
    const { left: token, right: next } = TOKEN_PARSER_FINAL(s);
    tokenArray.push(token);
    s = next;
  }
  return stream(tokenArray);
}
var ALL_SYMBOLS = [...TOKENS_PARSERS.map(({ symbol }) => symbol), TEXT_SYMBOL];

// src/Parser.js
var ERROR2 = new Error("Parse error");
var TYPES = {
  document: "document",
  paragraph: "paragraph",
  statement: "statement",
  title: "title",
  expression: "expression",
  expressionTypes: "expressionTypes",
  formula: "formula",
  anyBut: "anyBut",
  code: "code",
  lineCode: "lineCode",
  blockCode: "blockCode",
  link: "link",
  anonlink: "anonlink",
  linkExpression: "linkExpression",
  linkTypes: "linkTypes",
  linkRef: "linkRef",
  linkRefDef: "linkRefDef",
  footnote: "footnote",
  footnoteDef: "footnoteDef",
  italic: "italic",
  italicExpression: "italicExpression",
  italicType: "italicType",
  bold: "bold",
  boldExpression: "boldExpression",
  boldType: "boldType",
  media: "media",
  mediaRefDef: "mediaRefDef",
  macroDef: "macroDef",
  macroApp: "macroApp",
  macroArgs: "macroArgs",
  macroFunctionName: "macroFunctionName",
  macroAppItem: "macroAppItem",
  macroAppItemAux: "macroAppItemAux",
  text: "text",
  list: "list",
  ulist: "ulist",
  olist: "olist",
  listItem: "listItem",
  break: "break",
  singleBut: "singleBut",
  html: "html",
  startTag: "startTag",
  emptyTag: "emptyTag",
  commentTag: "commentTag",
  innerHtml: "innerHtml",
  innerHtmlTypes: "innerHtmlTypes",
  endTag: "endTag",
  tagAttrName: "tagAttrName",
  attr: "attr",
  attrs: "attrs"
};
function parse(string) {
  const input = string && !string.endsWith(`
`) ? `${string}
` : string;
  const charStream = stream(input);
  const tokenStream = tokenizer(charStream);
  const document2 = parseDocument(tokenStream);
  return document2.left;
}
var parseDocument = memo((stream) => {
  return or(() => {
    const { left: paragraph, right: nextStream1 } = parseParagraph(stream);
    const { left: document2, right: nextStream2 } = parseDocument(nextStream1);
    return pair({
      type: TYPES.document,
      paragraphs: [paragraph, ...document2.paragraphs]
    }, nextStream2);
  }, () => pair({
    type: TYPES.document,
    paragraphs: []
  }, stream));
});
var parseParagraph = memo((stream) => {
  return or(() => {
    const { left: List, right: nextStream } = parseList(0)(stream);
    return pair({ type: TYPES.paragraph, List }, nextStream);
  }, () => {
    const { left: Statement, right: nextStream } = parseStatement(stream);
    if (nextStream.head().type === `
`) {
      return pair({ type: TYPES.paragraph, Statement }, nextStream.tail());
    }
    throw ERROR2;
  });
});
var parseStatement = memo((stream) => {
  return or(() => {
    const { left: Title, right: nextStream } = parseTitle(stream);
    return pair({ type: TYPES.statement, Title }, nextStream);
  }, () => {
    const { left: FootnoteDef, right: nextStream } = parseFootnoteDef(stream);
    return pair({ type: TYPES.statement, FootnoteDef }, nextStream);
  }, () => {
    const { left: LinkRefDef, right: nextStream } = parseLinkRefDef(stream);
    return pair({ type: TYPES.statement, LinkRefDef }, nextStream);
  }, () => {
    const { left: Break, right: nextStream } = parseBreak(stream);
    return pair({ type: TYPES.statement, Break }, nextStream);
  }, () => {
    const { left: Expression, right: nextStream } = parseExpression(stream);
    return pair({ type: TYPES.statement, Expression }, nextStream);
  });
});
var parseTitle = memo((stream) => {
  if (stream.head().type === "#") {
    const level = stream.head().repeat;
    const filterNextSpace = filterSpace(stream.tail());
    const { left: Expression, right: nextStream } = parseExpression(filterNextSpace);
    return pair({ type: TYPES.title, Expression, level }, nextStream);
  }
  throw ERROR2;
});
var parseExpression = memo((stream) => {
  return or(() => {
    const { left: ExpressionTypes, right: nextStream } = parseExpressionTypes(stream);
    const { left: Expression, right: nextNextStream } = parseExpression(nextStream);
    return pair({
      type: TYPES.expression,
      expressions: simplifyText([ExpressionTypes, ...Expression.expressions])
    }, nextNextStream);
  }, () => pair({
    type: TYPES.expression,
    expressions: []
  }, stream));
});
var parseExpressionTypes = memo((stream) => {
  return or(() => {
    const { left: Formula, right: nextStream } = parseFormula(stream);
    return pair({ type: TYPES.expressionTypes, Formula }, nextStream);
  }, () => {
    const { left: Code, right: nextStream } = parseCode(stream);
    return pair({ type: TYPES.expressionTypes, Code }, nextStream);
  }, () => {
    const { left: Footnote, right: nextStream } = parseFootnote(stream);
    return pair({ type: TYPES.expressionTypes, Footnote }, nextStream);
  }, () => {
    const { left: Link, right: nextStream } = parseLink(stream);
    return pair({ type: TYPES.expressionTypes, Link }, nextStream);
  }, () => {
    const { left: Media, right: nextStream } = parseMedia(stream);
    return pair({ type: TYPES.expressionTypes, Media }, nextStream);
  }, () => {
    const { left: Italic, right: nextStream } = parseItalic(stream);
    return pair({ type: TYPES.expressionTypes, Italic }, nextStream);
  }, () => {
    const { left: Bold, right: nextStream } = parseBold(stream);
    return pair({ type: TYPES.expressionTypes, Bold }, nextStream);
  }, () => {
    const { left: MacroDef, right: nextStream } = parseMacroDef(stream);
    return pair({ type: TYPES.expressionTypes, MacroDef }, nextStream);
  }, () => {
    const { left: MacroApp, right: nextStream } = parseMacroApp(stream);
    return pair({ type: TYPES.expressionTypes, MacroApp }, nextStream);
  }, () => {
    const { left: Html, right: nextStream } = parseHtml(stream);
    return pair({ type: TYPES.expressionTypes, Html }, nextStream);
  }, () => {
    const { left: Text, right: nextStream } = parseText(stream);
    return pair({ type: TYPES.expressionTypes, Text }, nextStream);
  });
});
var parseFormula = memo((stream) => {
  const token = stream.head();
  const repeat = token.repeat;
  if (token.type === "$") {
    const { left: AnyBut, right: nextStream } = parseAnyBut((token) => token.type === "$")(stream.tail());
    const nextToken = nextStream.head();
    if (nextToken.type === "$" && nextToken?.repeat === repeat) {
      return pair({
        type: TYPES.formula,
        equation: AnyBut.text,
        isInline: nextToken?.repeat === 1
      }, nextStream.tail());
    }
  }
  throw ERROR2;
});
function parseAnyBut(tokenPredicate) {
  return memo((stream) => {
    let nextStream = stream;
    const textArray = [];
    while (!nextStream.isEmpty() && !tokenPredicate(nextStream.head())) {
      textArray.push(nextStream.head().text);
      nextStream = nextStream.tail();
    }
    return pair({ type: TYPES.anyBut, text: textArray.join("") }, nextStream);
  });
}
var parseCode = memo((stream) => {
  return or(() => {
    const { left: LineCode, right: nextStream } = parseLineCode(stream);
    return pair({ type: TYPES.code, LineCode }, nextStream);
  }, () => {
    const { left: BlockCode, right: nextStream } = parseBlockCode(stream);
    return pair({ type: TYPES.code, BlockCode }, nextStream);
  });
});
var parseLineCode = memo((stream) => {
  const lineCodeTokenPredicate = (t) => t.type === "`";
  const token = stream.head();
  if (lineCodeTokenPredicate(token)) {
    const { left: AnyBut, right: nextStream } = parseAnyBut((t) => lineCodeTokenPredicate(t))(stream.tail());
    if (lineCodeTokenPredicate(nextStream.head())) {
      return pair({ type: TYPES.lineCode, code: AnyBut.text }, nextStream.tail());
    }
  }
  throw ERROR2;
});
var parseBlockCode = memo((stream) => {
  const blockCodeTokenPredicate = (t) => t.type === CODE_SYMBOL;
  const token = stream.head();
  if (blockCodeTokenPredicate(token)) {
    const { left: languageAnyBut, right: nextStream } = parseAnyBut((t) => t.type === `
`)(stream.tail());
    const { left: AnyBut, right: nextNextStream } = parseAnyBut(blockCodeTokenPredicate)(nextStream.tail());
    if (blockCodeTokenPredicate(nextNextStream.head())) {
      return pair({
        type: TYPES.blockCode,
        code: AnyBut.text,
        language: languageAnyBut.text.trim()
      }, nextNextStream.tail());
    }
  }
  throw ERROR2;
});
var parseLink = memo((stream) => {
  return or(() => {
    const { left: AnonLink, right: nextStream } = parseAnonLink(stream);
    return pair({ type: TYPES.link, AnonLink }, nextStream);
  }, () => {
    const { left: LinkRef, right: nextStream } = parseLinkRef(stream);
    return pair({ type: TYPES.link, LinkRef }, nextStream);
  });
});
function createStringParser(string) {
  let tokenStream = tokenizer(stream(string));
  return memo((stream) => {
    let s = stream;
    while (!tokenStream.isEmpty()) {
      if (s.head().text !== tokenStream.head().text)
        throw ERROR2;
      s = s.tail();
      tokenStream = tokenStream.tail();
    }
    return pair(string, s);
  });
}
var parseAnonLink = memo((stream) => {
  return or(() => {
    const cleanStream = eatSpaces(stream);
    const { left: httpStr, right: nextStream } = or(() => createStringParser("https://")(cleanStream), () => createStringParser("http://")(cleanStream));
    const { left: AnyBut, right: nextStream2 } = parseAnyBut((s) => s.type === " " || s.type === `
` || s.type === "\t")(nextStream);
    const url = httpStr + AnyBut.text;
    return pair({
      type: TYPES.anonlink,
      LinkExpression: {
        type: TYPES.linkExpression,
        expressions: [{ type: TYPES.linkTypes, SingleBut: { type: TYPES.singleBut, text: url } }]
      },
      link: url
    }, nextStream2);
  }, () => {
    return success(stream).filter((nextStream) => {
      const token = nextStream.head();
      return token.type === "[";
    }).map((nextStream) => {
      return parseLinkExpression(nextStream.tail());
    }).filter(({ right: nextStream }) => {
      const token = nextStream.head();
      return token.type === "]";
    }).filter(({ right: nextStream }) => {
      const token = nextStream.tail().head();
      return token.type === "(";
    }).map(({ left: LinkExpression, right: nextStream }) => {
      const { left: AnyBut, right: nextStream2 } = parseAnyBut((token) => token.type === ")")(nextStream.take(2));
      return { LinkExpression, AnyBut, nextStream: nextStream2 };
    }).filter(({ nextStream }) => {
      const token = nextStream.head();
      return token.type === ")";
    }).map(({ LinkExpression, AnyBut, nextStream }) => {
      return pair({
        type: TYPES.anonlink,
        LinkExpression,
        link: AnyBut.text
      }, nextStream.tail());
    }).orCatch(() => {
      throw ERROR2;
    });
  });
});
var parseLinkExpression = memo((stream) => {
  return or(() => {
    const { left: LinkTypes, right: nextStream } = parseLinkTypes(stream);
    const { left: LinkExpression, right: nextNextStream } = parseLinkExpression(nextStream);
    return pair({
      type: TYPES.linkExpression,
      expressions: simplifySingleBut([LinkTypes, ...LinkExpression.expressions])
    }, nextNextStream);
  }, () => pair({ type: TYPES.linkExpression, expressions: [] }, stream));
});
var parseLinkTypes = memo((stream) => {
  return or(() => {
    const { left: Formula, right: nextStream } = parseFormula(stream);
    return pair({ type: TYPES.linkTypes, Formula }, nextStream);
  }, () => {
    const { left: Html, right: nextStream } = parseHtml(stream);
    return pair({ type: TYPES.linkTypes, Html }, nextStream);
  }, () => {
    const { left: Code, right: nextStream } = parseCode(stream);
    return pair({ type: TYPES.linkTypes, Code }, nextStream);
  }, () => {
    const { left: Italic, right: nextStream } = parseItalic(stream);
    return pair({ type: TYPES.linkTypes, Italic }, nextStream);
  }, () => {
    const { left: Bold, right: nextStream } = parseBold(stream);
    return pair({ type: TYPES.linkTypes, Bold }, nextStream);
  }, () => {
    const { left: MacroApp, right: nextStream } = parseMacroApp(stream);
    return pair({ type: TYPES.linkTypes, MacroApp }, nextStream);
  }, () => {
    const { left: Link, right: nextStream } = parseLink(stream);
    return pair({ type: TYPES.linkTypes, Link }, nextStream);
  }, () => {
    const { left: Media, right: nextStream } = parseMedia(stream);
    return pair({ type: TYPES.linkTypes, Media }, nextStream);
  }, () => {
    const { left: SingleBut, right: nextStream } = parseSingleBut((token) => [`
`, "]"].includes(token.type))(stream);
    return pair({ type: TYPES.linkTypes, SingleBut }, nextStream);
  });
});
var parseLinkRef = memo((stream) => {
  return success(stream).filter((nextStream) => {
    const token = nextStream.head();
    return token.type === "[";
  }).map((nextStream) => {
    return parseLinkExpression(nextStream.tail());
  }).filter(({ right: nextStream }) => {
    const token = nextStream.head();
    return token.type === "]";
  }).filter(({ right: nextStream }) => {
    const token = nextStream.tail().head();
    return token.type === "[";
  }).map(({ left: LinkExpression, right: nextStream }) => {
    const { left: AnyBut, right: nextStream2 } = parseAnyBut((token) => token.type === "]")(nextStream.tail().tail());
    return { LinkExpression, AnyBut, nextStream: nextStream2 };
  }).filter(({ nextStream }) => {
    const token = nextStream.head();
    return token.type === "]";
  }).map(({ LinkExpression, AnyBut, nextStream }) => {
    return pair({
      type: TYPES.linkRef,
      LinkExpression,
      id: AnyBut.text
    }, nextStream.tail());
  }).orCatch(() => {
    throw ERROR2;
  });
});
var parseLinkRefDef = memo((stream) => {
  return success(stream).filter((nextStream) => {
    const token = nextStream.head();
    return token.type === "[";
  }).map((nextStream) => {
    return parseAnyBut((token) => token.type === "]")(nextStream.tail());
  }).filter(({ right: nextStream }) => {
    const token = nextStream.tail().head();
    return token.type === ":";
  }).map(({ left: AnyButRef, right: nextStream }) => {
    const nextStream2 = filterSpace(nextStream.tail().tail());
    const { left: AnyButDef, right: nextStream3 } = parseAnyBut((token) => token.type === `
`)(nextStream2);
    return pair({
      type: TYPES.linkRefDef,
      id: AnyButRef.text,
      url: AnyButDef.text
    }, nextStream3);
  }).orCatch(() => {
    throw ERROR2;
  });
});
var parseFootnote = memo((stream) => {
  if (stream.head().type === "[") {
    const nextStream = stream.tail();
    if (nextStream.head().type === "^") {
      const { left: AnyBut, right: nextStream1 } = parseAnyBut((token) => token.type === "]")(nextStream.tail());
      return pair({ type: TYPES.footnote, id: AnyBut.text }, nextStream1.tail());
    }
  }
  throw ERROR2;
});
var parseFootnoteDef = memo((stream) => {
  return success(stream).filter((nextStream) => {
    const token = nextStream.head();
    return token.type === "[";
  }).filter((nextStream) => {
    const token = nextStream.tail().head();
    return token.type === "^";
  }).map((nextStream) => {
    return parseAnyBut((token) => token.type === "]")(nextStream.tail().tail());
  }).filter(({ right: nextStream }) => {
    const token = nextStream.tail().head();
    return token.type === ":";
  }).map(({ left: AnyBut, right: nextStream }) => {
    const nextStream2 = filterSpace(nextStream.tail());
    const { left: Expression, right: nextStream3 } = parseExpression(nextStream2);
    return pair({
      type: TYPES.footnoteDef,
      id: AnyBut.text,
      Expression
    }, nextStream3);
  }).orCatch(() => {
    throw ERROR2;
  });
});
var parseItalic = memo((stream) => {
  return success(stream).filter((nextStream) => {
    const token = nextStream.head();
    return token.type === "_";
  }).map((nextStream) => {
    return parseItalicExpression(nextStream.tail());
  }).filter(({ right: nextStream }) => {
    const token = nextStream.head();
    return token.type === "_";
  }).map(({ left: ItalicExpression, right: nextStream }) => {
    return pair({ type: TYPES.italic, ItalicExpression }, nextStream.tail());
  }).orCatch(() => {
    throw ERROR2;
  });
});
var parseItalicExpression = memo((stream) => {
  return or(() => {
    const { left: ItalicType, right: nextStream } = parseItalicType(stream);
    const { left: ItalicExpression, right: nextNextStream } = parseItalicExpression(nextStream);
    return pair({
      type: TYPES.italicExpression,
      expressions: simplifySingleBut([ItalicType, ...ItalicExpression.expressions])
    }, nextNextStream);
  }, () => pair({ type: TYPES.italicExpression, expressions: [] }, stream));
});
var parseItalicType = memo((stream) => {
  return or(() => {
    const { left: Bold, right: nextStream } = parseBold(stream);
    return pair({ type: TYPES.italicType, Bold }, nextStream);
  }, () => {
    const { left: Link, right: nextStream } = parseLink(stream);
    return pair({ type: TYPES.italicType, Link }, nextStream);
  }, () => {
    const { left: MacroApp, right: nextStream } = parseMacroApp(stream);
    return pair({ type: TYPES.italicType, MacroApp }, nextStream);
  }, () => {
    const { left: SingleBut, right: nextStream } = parseSingleBut((token) => [`
`, "_"].includes(token.type))(stream);
    return pair({ type: TYPES.italicType, SingleBut }, nextStream);
  });
});
var parseBold = memo((stream) => {
  return success(stream).filter((nextStream) => {
    const token = nextStream.head();
    return token.type === "*";
  }).map((nextStream) => {
    return parseBoldExpression(nextStream.tail());
  }).filter(({ right: nextStream }) => {
    const token = nextStream.head();
    return token.type === "*";
  }).map(({ left: BoldExpression, right: nextStream }) => {
    return pair({ type: TYPES.bold, BoldExpression }, nextStream.tail());
  }).orCatch(() => {
    throw ERROR2;
  });
});
var parseBoldExpression = memo((stream) => {
  return or(() => {
    const { left: BoldType, right: nextStream } = parseBoldType(stream);
    const { left: BoldExpression, right: nextNextStream } = parseBoldExpression(nextStream);
    return pair({
      type: TYPES.boldExpression,
      expressions: simplifySingleBut([BoldType, ...BoldExpression.expressions])
    }, nextNextStream);
  }, () => pair({ type: TYPES.boldExpression, expressions: [] }, stream));
});
var parseBoldType = memo((stream) => {
  return or(() => {
    const { left: Italic, right: nextStream } = parseItalic(stream);
    return pair({ type: TYPES.boldType, Italic }, nextStream);
  }, () => {
    const { left: Link, right: nextStream } = parseLink(stream);
    return pair({ type: TYPES.boldType, Link }, nextStream);
  }, () => {
    const { left: MacroApp, right: nextStream } = parseMacroApp(stream);
    return pair({ type: TYPES.boldType, MacroApp }, nextStream);
  }, () => {
    const { left: SingleBut, right: nextStream } = parseSingleBut((token) => [`
`, "*"].includes(token.type))(stream);
    return pair({ type: TYPES.boldType, SingleBut }, nextStream);
  });
});
var parseMedia = memo((stream) => {
  const token = stream.head();
  if (token.type === "!") {
    const { left: Link, right: nextStream } = parseLink(stream.tail());
    return pair({ type: TYPES.media, Link }, nextStream);
  }
});
var parseMacroFunctionName = memo((stream) => {
  const { left: AnyBut, right: nextStream } = parseAnyBut((token) => token.type === "(" || token.type === `
`)(stream);
  if (AnyBut.text.length === 0)
    throw ERROR2;
  return pair({ type: TYPES.macroFunctionName, name: AnyBut.text }, nextStream);
});
var parseMacroArgs = memo((stream) => {
  const { left: AnyBut, right: nextStream } = parseAnyBut((token) => token.type === ")" || token.type === `
`)(stream);
  if (nextStream.head().type === `
`)
    throw ERROR2;
  return pair({ type: TYPES.macroArgs, args: AnyBut.text }, nextStream);
});
var parseMacroApp = memo((stream) => {
  return success(stream).filter((nextStream) => {
    const token = nextStream.head();
    return token.type === "@";
  }).map((nextStream) => {
    return parseMacroFunctionName(nextStream.tail());
  }).map(({ left: MacroFunctionName, right: nextStream }) => {
    const { left: MacroArgs, right: nextStream2 } = parseMacroArgs(nextStream.tail());
    return { MacroFunctionName, MacroArgs, nextStream: nextStream2.tail() };
  }).map(({ MacroFunctionName, MacroArgs, nextStream }) => {
    const filterNextSpace = eatSpaces(nextStream);
    if (filterNextSpace.head().type === "{") {
      const { left: MacroAppItem, right: nextStream2 } = parseMacroAppItem(filterNextSpace.tail());
      if (nextStream2.head().type === "}") {
        return pair({
          type: TYPES.macroApp,
          macroName: MacroFunctionName.name,
          args: MacroArgs.args,
          input: MacroAppItem.text
        }, nextStream2.tail());
      }
    }
    return pair({
      type: TYPES.macroApp,
      macroName: MacroFunctionName.name,
      args: MacroArgs.args,
      input: ""
    }, nextStream);
  }).orCatch(() => {
    throw ERROR2;
  });
});
var parseMacroAppItemAux = memo((stream) => {
  return or(() => {
    const { left: AnyButLeft, right: nextStream } = parseAnyBut((token) => token.type === "{")(stream);
    if (AnyButLeft.text.includes("}"))
      throw ERROR2;
    if (nextStream.head().type === "{") {
      const { left: innerMacroAppItem, right: nextStream1 } = parseMacroAppItem(nextStream.tail());
      if (nextStream1.head().type === "}") {
        return pair({
          type: TYPES.macroAppItemAux,
          text: `${AnyButLeft.text}{${innerMacroAppItem.text}}`
        }, nextStream1.tail());
      }
    }
  }, () => {
    const { left: AnyBut, right: nextStream } = parseAnyBut((token) => token.type === "}")(stream);
    return pair({
      type: TYPES.macroAppItemAux,
      text: `${AnyBut.text}`
    }, nextStream);
  });
});
var parseMacroAppItem = memo((stream) => {
  return or(() => {
    const { left: MacroAppItemAux, right: nextStream } = parseMacroAppItemAux(stream);
    const { left: MacroAppItem, right: nextNextStream } = parseMacroAppItem(nextStream);
    return pair({
      type: TYPES.macroAppItem,
      text: `${MacroAppItemAux.text}${MacroAppItem.text}`
    }, nextNextStream);
  }, () => pair({
    type: TYPES.macroAppItem,
    text: ""
  }, stream));
});
var parseMacroDef = memo((stream) => {
  if (stream.head().type === MACRO_IMPORT_SYMBOL) {
    const { left: AnyBut, right: nextStream } = parseAnyBut((token) => MACRO_IMPORT_SYMBOL === token.type)(stream.tail());
    const nextStream1 = nextStream.tail();
    return pair({
      type: TYPES.macroDef,
      macroDefCode: AnyBut.text
    }, nextStream1);
  }
  throw ERROR2;
});
var parseText = memo((stream) => {
  return or(() => {
    const { left: AnyBut, right: nextStream } = parseAnyBut((t) => !(t.type === TEXT_SYMBOL || t.type === " "))(stream);
    if (AnyBut.text.length > 0) {
      return pair({ type: TYPES.text, text: AnyBut.text }, nextStream);
    }
    throw ERROR2;
  }, () => {
    const token = stream.head();
    if (token.type !== `
` && token.type !== "</") {
      return pair({ type: TYPES.text, text: stream.head().text }, stream.tail());
    }
    throw ERROR2;
  });
});
function parseList(n) {
  return memo((stream) => {
    return or(() => {
      const { left: UList, right: nextStream } = parseUList(n)(stream);
      return pair({ type: TYPES.list, UList }, nextStream);
    }, () => {
      const { left: OList, right: nextStream } = parseOList(n)(stream);
      return pair({ type: TYPES.list, OList }, nextStream);
    });
  });
}
function parseUList(n) {
  return memo((stream) => {
    return or(() => {
      const { left: ListItem, right: stream1 } = parseListItem(n, "-")(stream);
      const { left: UList, right: stream2 } = parseUList(n)(stream1);
      return pair({
        type: TYPES.ulist,
        list: [ListItem, ...UList.list]
      }, stream2);
    }, () => {
      const { left: ListItem, right: stream1 } = parseListItem(n, "-")(stream);
      return pair({ type: TYPES.ulist, list: [ListItem] }, stream1);
    });
  });
}
function parseOList(n) {
  return memo((stream) => {
    return or(() => {
      const { left: ListItem, right: stream1 } = or(() => parseListItem(n, "+")(stream), () => parseListItem(n, ORDER_LIST_SYMBOL)(stream));
      const { left: OList, right: stream2 } = parseOList(n)(stream1);
      return pair({
        type: TYPES.olist,
        list: [ListItem, ...OList.list]
      }, stream2);
    }, () => {
      const { left: ListItem, right: stream1 } = or(() => parseListItem(n, "+")(stream), () => parseListItem(n, ORDER_LIST_SYMBOL)(stream));
      return pair({ type: TYPES.olist, list: [ListItem] }, stream1);
    });
  });
}
function parseListItemExpression({ stream, n, λ }) {
  return success(stream).map((nextNextStream) => {
    return indentation(n, nextNextStream);
  }).filter((nextStream) => {
    return λ === nextStream.head().type;
  }).map((nextStream) => {
    const filterNextSpace = filterSpace(nextStream.tail());
    return parseExpression(filterNextSpace);
  }).filter(({ right: nextStream }) => {
    return nextStream.head().type === `
`;
  }).map(({ left: Expression, right: nextStream }) => {
    return pair(Expression, nextStream.tail());
  }).orCatch(() => {
    throw ERROR2;
  });
}
function parseListItem(n, λ) {
  return memo((stream) => {
    return or(() => {
      const { left: Expression, right: stream2 } = parseListItemExpression({ stream, n, λ });
      const { left: List, right: stream3 } = parseList(n + 1)(stream2);
      return pair({
        type: TYPES.listItem,
        Expression,
        children: List
      }, stream3);
    }, () => {
      const { left: Expression, right: stream2 } = parseListItemExpression({ stream, n, λ });
      return pair({
        type: TYPES.listItem,
        Expression
      }, stream2);
    });
  });
}
var parseBreak = memo((stream) => {
  const token = stream.head();
  if (token.type === LINE_SEPARATOR_SYMBOL) {
    return pair({ type: TYPES.break }, stream.tail());
  }
});
function parseSingleBut(tokenPredicate) {
  return memo((stream) => {
    const token = stream.head();
    if (!tokenPredicate(token)) {
      const text = token.text || "";
      return pair({ type: TYPES.singleBut, text }, stream.tail());
    }
    throw ERROR2;
  });
}
var parseHtml = memo((stream) => {
  return or(() => {
    const { left: StartTag, right: nextStream1 } = parseStartTag(stream);
    const { left: InnerHtml, right: nextStream2 } = returnOne([
      {
        predicate: () => StartTag.tag === "style" || StartTag.tag === "script",
        value: (ss) => parseSimpleInnerHtml(ss)
      }
    ], (ss) => parseInnerHtml(ss))(nextStream1);
    const { left: EndTag, right: nextStream3 } = parseEndTag(nextStream2);
    return pair({ type: TYPES.html, StartTag, InnerHtml, EndTag }, nextStream3);
  }, () => {
    const { left: EmptyTag, right: nextStream } = parseEmptyTag(stream);
    return pair({ type: TYPES.html, EmptyTag }, nextStream);
  }, () => {
    const { left: CommentTag, right: nextStream } = parseCommentTag(stream);
    return pair({ type: TYPES.html, CommentTag }, nextStream);
  });
});
var parseStartTag = memo((stream) => {
  const token = stream.head();
  if (token.type === "<") {
    const nextStream1 = eatSpaces(stream.tail());
    const { left: tagName, right: nextStream2 } = parseTagAttrName(nextStream1);
    const nextStream3 = eatSpacesTabsAndNewLines(nextStream2);
    const { left: Attrs, right: nextStream4 } = parseAttrs(nextStream3);
    const nextStream5 = eatSpacesTabsAndNewLines(nextStream4);
    if (nextStream5.head().type === ">") {
      return pair({ type: TYPES.startTag, tag: tagName.text, Attrs }, nextStream5.tail());
    }
  }
  throw ERROR2;
});
var parseEmptyTag = memo((stream) => {
  const token = stream.head();
  if (token.type === "<") {
    const nextStream1 = eatSpaces(stream.tail());
    const { left: tagName, right: nextStream2 } = parseTagAttrName(nextStream1);
    const nextStream3 = eatSpacesTabsAndNewLines(nextStream2);
    const { left: Attrs, right: nextStream4 } = parseAttrs(nextStream3);
    const nextStream5 = eatSpacesTabsAndNewLines(nextStream4);
    if (nextStream5.head().type === "/>") {
      return pair({ type: TYPES.emptyTag, tag: tagName.text, Attrs }, nextStream5.tail());
    }
  }
  throw ERROR2;
});
var parseCommentTag = memo((stream) => {
  return success(stream).filter((nextStream) => {
    return nextStream.head().type === "<!--";
  }).map((nextStream) => {
    const { left: AnyBut, right: nextStream1 } = parseAnyBut((token) => token.type === "-->")(nextStream.tail());
    if (AnyBut.text.length > 0)
      return pair({ type: TYPES.commentTag }, nextStream1.tail());
    throw ERROR2;
  }).orCatch(() => {
    throw ERROR2;
  });
});
function parseTagAttrName(tokenStream) {
  const strBuffer = [];
  let s = tokenStream;
  if (isNumeric(s.head().text))
    throw ERROR2;
  while (!s.isEmpty()) {
    const { left: string, right: nextStream } = parseCharAlphaNumName(s);
    if (string === "")
      break;
    strBuffer.push(string);
    s = nextStream;
  }
  if (strBuffer.length === 0)
    throw ERROR2;
  return pair({ type: TYPES.tagAttrName, text: strBuffer.join("") }, s);
}
function parseCharAlphaNumName(tokenStream) {
  const strBuffer = [];
  let s = tokenStream;
  while (!s.isEmpty() && (s.head().type === "text" || s.head().type === "-" || s.head().type === ":")) {
    if (s.head().type === "text") {
      let charStream = stream(s.head().text);
      while (!charStream.isEmpty() && isAlphaNumeric(charStream.head())) {
        strBuffer.push(charStream.head());
        charStream = charStream.tail();
      }
    }
    if (s.head().type === "-") {
      strBuffer.push("-");
    }
    if (s.head().type === ":") {
      strBuffer.push(":");
    }
    s = s.tail();
  }
  return pair(strBuffer.join(""), s);
}
var parseAttrs = memo((stream) => {
  return or(() => {
    const { left: Attr, right: nextStream } = parseAttr(stream);
    const nextStreamNoSpaces = eatSpacesTabsAndNewLines(nextStream);
    const { left: Attrs, right: nextStream1 } = parseAttrs(nextStreamNoSpaces);
    return pair({
      type: TYPES.attrs,
      attributes: [Attr, ...Attrs.attributes]
    }, nextStream1);
  }, () => {
    return pair({
      type: TYPES.attrs,
      attributes: []
    }, stream);
  });
});
var parseAttr = memo((stream) => {
  return or(() => {
    return success(stream).map((nextStream) => {
      return parseTagAttrName(nextStream);
    }).filter(({ right: nextStream }) => {
      return nextStream.head().type === "=" && nextStream.tail().head().type === '"';
    }).map(({ left: attrName, right: nextStream }) => {
      const { left: AnyBut, right: nextStream1 } = parseAnyBut((token) => token.type === '"')(nextStream.tail().tail());
      return pair({
        type: TYPES.attr,
        attributeName: attrName.text,
        attributeValue: AnyBut.text
      }, nextStream1.tail());
    }).orCatch(() => {
      throw ERROR2;
    });
  }, () => {
    return success(stream).map((nextStream) => {
      return parseTagAttrName(nextStream);
    }).filter(({ right: nextStream }) => {
      return nextStream.head().type === "=" && nextStream.tail().head().type === "'";
    }).map(({ left: attrName, right: nextStream }) => {
      const { left: AnyBut, right: nextStream1 } = parseAnyBut((token) => token.type === "'")(nextStream.tail().tail());
      return pair({
        type: TYPES.attr,
        attributeName: attrName.text,
        attributeValue: AnyBut.text
      }, nextStream1.tail());
    }).orCatch(() => {
      throw ERROR2;
    });
  }, () => {
    return success(stream).map((nextStream) => {
      return parseTagAttrName(nextStream);
    }).map(({ left: attrName, right: nextStream }) => {
      return pair({
        type: TYPES.attr,
        attributeName: attrName.text,
        attributeValue: '"true"'
      }, nextStream);
    }).orCatch(() => {
      throw ERROR2;
    });
  });
});
var parseInnerHtml = memo((stream) => {
  return or(() => {
    const { left: InnerHtmlTypes, right: nextStream } = parseInnerHtmlTypes(stream);
    const { left: InnerHtml, right: nextStream1 } = parseInnerHtml(nextStream);
    return pair({
      type: TYPES.innerHtml,
      innerHtmls: [InnerHtmlTypes, ...InnerHtml.innerHtmls]
    }, nextStream1);
  }, () => {
    return pair({
      type: TYPES.innerHtml,
      innerHtmls: []
    }, stream);
  });
});
var parseSimpleInnerHtml = memo((stream) => {
  const { left: AnyBut, right: nextStream } = parseAnyBut((token) => token.type === "</")(stream);
  const text = AnyBut.text;
  return pair({
    type: TYPES.innerHtml,
    innerHtmls: [{
      type: TYPES.innerHtmlTypes,
      text
    }]
  }, nextStream);
});
var parseInnerHtmlTypes = memo((stream) => {
  const filteredStream = eatSymbolsWhile(stream, (token) => token.type === " " || token.type === "\t" || token.type === `
`);
  return or(() => {
    const { left: Html, right: nextStream } = parseHtml(filteredStream);
    return pair({
      type: TYPES.innerHtmlTypes,
      Html
    }, nextStream);
  }, () => {
    const { left: Paragraph, right: nextStream } = parseParagraph(filteredStream);
    return pair({
      type: TYPES.innerHtmlTypes,
      Paragraph
    }, nextStream);
  }, () => {
    const { left: Expression, right: nextStream } = parseExpression(filteredStream);
    if (Expression.expressions.length === 0)
      throw ERROR2;
    return pair({
      type: TYPES.innerHtmlTypes,
      Expression
    }, nextStream);
  });
});
var parseEndTag = memo((stream) => {
  const filteredStream = eatSpacesTabsAndNewLines(stream);
  const token = filteredStream.head();
  if (token.type === "</") {
    const nextStream1 = eatSpaces(filteredStream.tail());
    const { left: tagName, right: nextStream2 } = parseTagAttrName(nextStream1);
    const nextStream3 = eatSpaces(nextStream2);
    if (nextStream3.head().type === ">") {
      return pair({ type: TYPES.endTag, tag: tagName.text }, nextStream3.tail());
    }
  }
  throw ERROR2;
});
function filterSpace(stream) {
  return stream.head().type !== " " ? stream : stream.tail();
}
var indentation = (n, stream) => {
  return eatNSymbol(n, (s) => s.head().type === " " || s.head().type === "\t")(stream);
};
function simplifySingleBut(expressions) {
  let groupText = [];
  const newExpressions = [];
  const groupSingleBut = (singleList) => ({
    type: TYPES.linkTypes,
    SingleBut: {
      type: TYPES.singleBut,
      text: singleList.map(({ SingleBut }) => SingleBut.text).join("")
    }
  });
  expressions.forEach((expression) => {
    if (expression.SingleBut) {
      groupText.push(expression);
    } else {
      if (groupText.length) {
        newExpressions.push(groupSingleBut(groupText));
        groupText = [];
      }
      newExpressions.push(expression);
    }
  });
  if (groupText.length)
    newExpressions.push(groupSingleBut(groupText));
  return newExpressions;
}
function simplifyText(expressions) {
  let groupedText = [];
  const newExpressions = [];
  const groupText = (textList) => ({
    type: TYPES.expressionTypes,
    Text: {
      type: TYPES.text,
      text: textList.map(({ Text }) => Text.text).join("")
    }
  });
  expressions.forEach((expression) => {
    if (expression.Text) {
      groupedText.push(expression);
    } else {
      if (groupedText.length) {
        newExpressions.push(groupText(groupedText));
        groupedText = [];
      }
      newExpressions.push(expression);
    }
  });
  if (groupedText.length)
    newExpressions.push(groupText(groupedText));
  return newExpressions;
}
function memo(fn) {
  const cache = new Map;
  return function(stream) {
    const key = hashTokens(stream);
    if (cache.has(key)) {
      const result = cache.get(key);
      if (result && result.throw) {
        throw result.throw;
      }
      return result;
    } else {
      try {
        const result = fn(stream);
        cache.set(key, result);
        return result;
      } catch (e) {
        cache.set(key, { throw: e });
        throw e;
      }
    }
  };
}
function hashTokens(tokens) {
  const str = tokens.map((t) => t.type !== "text" ? t.type : t.text).join("|");
  let hash = 0;
  for (let i = 0;i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash;
  }
  return hash;
}
export {
  TYPES,
  parse,
  parseExpression,
  parseTagAttrName
};
