const isGithub = window.location.host === "pedroth.github.io";
const NABLA_WORD = isGithub ? "/nabladown.js" : ""

const { maybe, stream } = await import(NABLA_WORD + "/dist/web/index.js")
const { render } = await import(NABLA_WORD + "/dist/web/Render.js")
const { render: codeRender } = await import(NABLA_WORD + "/dist/web/CodeRender/CodeRender.js");
const { render: mathRender } = await import(NABLA_WORD + "/dist/web/MathRender.js");
const { render: nablaRender, renderToString } = await import(NABLA_WORD + "/dist/web/NabladownRender.js");
const { parse } = await import(NABLA_WORD + "/dist/web/Parser.js");
const { tokenizer } = await import(NABLA_WORD + "/dist/web/Lexer.js");

//========================================================================================
/*                                                                                      *
 *                                NABLADOWN LOCAL STORAGE                               *
 *                                                                                      */
//========================================================================================

const NablaLocalStorage = (() => {
  const namespace = "nabladown";
  return {
    getItem: key => {
      const ls = localStorage.getItem(namespace) || "{}";
      return JSON.parse(ls)[key];
    },
    setItem: (key, value) => {
      const ls = JSON.parse(localStorage.getItem(namespace)) || {};
      ls[key] = value;
      localStorage.setItem(namespace, JSON.stringify(ls));
      return this;
    }
  };
})();

//========================================================================================
/*                                                                                      *
 *                                         UTILS                                        *
 *                                                                                      */
//========================================================================================

function debounce(lambda, debounceTimeInMillis = 500) {
  let timerId;
  return function (...vars) {
    if (timerId) {
      clearTimeout(timerId);
    }
    timerId = setTimeout(() => {
      lambda(...vars);
    }, debounceTimeInMillis);
    return true;
  };
}

function removeAllChildNodes(parent) {
  while (parent.firstChild) {
    parent.removeChild(parent.firstChild);
  }
}

async function getTimedValue(lambda) {
  const t = performance.now();
  const value = await lambda()
  return [value, 1e-3 * (performance.now() - t)];
}
/**
 * () => Maybe<Worker>
 */
function getParseWorker() {
  return maybe(window.Worker)
    .map(() => isGithub
      ? new Worker("/nabladown.js/worker.js", { type: "module" })
      : new Worker("/worker.js", { type: "module" })
    )
    .map(parseWorker => {
      parseWorker.onmessageerror = e => console.error('Message error:', e);
      parseWorker.onmessage = e => {
        console.log("Message received from worker", e);
        const { ast, time, inputText } = e.data;
        selectedRender(ast, inputText);
        console.log(`Parsed in ${time} seconds`);
      };
      return parseWorker;
    })
}

async function getInput() {
  const NABLA_DOC_ADDRESS = "/test/resources/test2.nd";
  return (
    getURLData() ||
    NablaLocalStorage.getItem("input") ||
    await fetch(NABLA_DOC_ADDRESS)
      .then(data => {
        if (!data.ok) return fetch(NABLA_WORD + NABLA_DOC_ADDRESS)
        return data;
      })
      .then(data => data.text()) ||
    "#$\\nabla$ Nabladown`.js`\n <span style='background: blue'>Check it out</span> [here](https://www.github.com/pedroth/nabladown.js)\n"
  );
}

function getSelectedRenderName() {
  return NablaLocalStorage.getItem("selectedRender") || "Nabla";
}

function downloadNablaDownURL(output) {
  const body = output.contentDocument?.body;
  const file = `<!DOCTYPE html>
  <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta http-equiv="X-UA-Compatible" content="IE=edge" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>NablaDown Output</title>
    </head>
    <body>
    ${body ? body.innerHTML : ""}
    </body>
  </html>`;
  return URL.createObjectURL(
    new Blob([file], { type: "text/plain;charset=utf-8" })
  );
}

function getURLData() {
  const url = window.location.href;
  const split = url.split("#text=");
  if (split.length <= 1) return undefined;
  return decodeURI(split[1]);
}

//========================================================================================
/*                                                                                      *
 *                                          UI                                          *
 *                                                                                      */
//========================================================================================



function getIframeStyles() {
  const bundledStyles = Array.from(document.querySelectorAll('style'))
    .map(el => el.outerHTML).join('\n');
  return `<style>
    body { background-color: #1e1e1eff; color: whitesmoke; font-family: 'Courier New', Courier, monospace; padding: 0 1rem; }
    a:link { color: rgb(31, 111, 235); }
  </style>${bundledStyles}`;
}

function renderFactory({ selectedRender, exportHTMLIcon, output }) {
  // render function
  return async (tree, input) => {
    const [outputDOM, time] = await getTimedValue(async () => await selectedRender(tree, input));
    const doc = output.contentDocument;
    doc.open();
    doc.write(`<!DOCTYPE html><html><head>${getIframeStyles()}</head><body>${outputDOM.outerHTML}</body></html>`);
    doc.close();
    console.log(`Rendered in ${time} seconds`);
    setTimeout(() => {
      exportHTMLIcon.children[0].href = downloadNablaDownURL(output);
    }, 100);
  };
}

async function renderEditor(anchor) {
  // eslint-disable-next-line no-undef
  require.config({ paths: { vs: './vs-monaco/package/min/vs' } });
  return new Promise((re) => {
    // eslint-disable-next-line no-undef
    require(['vs/editor/editor.main'], function () {
      // eslint-disable-next-line no-undef
      re(monaco.editor.create(anchor, {
        value: "",
        fontSize: "16",
        theme: "vs-dark",
        lineNumbers: "on",
        insertSpaces: false,
        language: "markdown",
        automaticLayout: true,
        wordWrap: "wordWrapColumn",
      }));
    })
  });
}

function addEditorEventListener({
  editor,
  maybeParserWorker
}) {
  editor.onDidChangeModelContent(
    debounce(() => {
      const newInput = editor.getValue();
      NablaLocalStorage.setItem("input", newInput);
      maybeParserWorker
        .map(parseWorker => {
          // Way of not cloning data to worker
          const encoder = new TextEncoder();
          const buffer = encoder.encode(newInput).buffer;
          parseWorker.postMessage(buffer, [buffer]);
          return parseWorker;
        })
        .orElse(() => {
          selectedRender(parse(newInput), newInput);
        })
    })
  );
}

function renderGithub() {
  const icon = document.createElement("i");
  icon.setAttribute("class", "material-icons");
  const hyperLink = document.createElement("a");
  hyperLink.setAttribute("title", "Github")
  hyperLink.setAttribute("href", "https://www.github.com/pedroth/nabladown.js")
  hyperLink.setAttribute("target", "_blank")
  hyperLink.setAttribute("rel", "noopener")
  hyperLink.innerText = "code";
  icon.appendChild(hyperLink);
  return icon;
}

function renderExportHTML() {
  const icon = document.createElement("i");
  icon.setAttribute("class", "material-icons");
  const hyperLink = document.createElement("a");
  hyperLink.setAttribute("title", "Export html")
  hyperLink.setAttribute("href", "javascript:void(0)")
  hyperLink.setAttribute("rel", "noopener")
  hyperLink.innerText = "download";
  icon.appendChild(hyperLink);
  return icon;
}

function renderPermalink(editor) {
  const icon = document.createElement("i");
  icon.setAttribute("class", "material-icons");
  const hyperLink = document.createElement("a");
  hyperLink.setAttribute("title", "Permalink")
  hyperLink.setAttribute("href", "javascript:void(0)")
  hyperLink.innerText = "link";
  hyperLink.addEventListener("click", () => {
    const url = window.location.href;
    const baseUrl = url.split("#text=")[0];
    window.location.href = baseUrl + "#text=" + encodeURI(editor.getValue());
  });
  icon.appendChild(hyperLink);
  return icon;
}

function renderOutputSelector(props) {
  let { renderTypes, editor, exportHTMLIcon, output } = props;
  const selector = document.createElement("select");
  selector.setAttribute("class", "selector")
  selector.setAttribute("title", "renders")
  selector.setAttribute("name", "renders")
  Object.keys(renderTypes).forEach(name => {
    const option = document.createElement("option");
    option.setAttribute("value", name);
    if (getSelectedRenderName() === name) option.setAttribute("selected", "");
    option.innerText = name;
    selector.appendChild(option);
  });
  selector.addEventListener("change", e => {
    const renderName = e.target.value;
    selectedRender = renderFactory({
      selectedRender: renderTypes[renderName],
      exportHTMLIcon,
      output
    });
    NablaLocalStorage.setItem("selectedRender", renderName);
    const input = editor.getValue();
    selectedRender(parse(input), input);
  });
  return selector;
}

function renderToolsUI({ renderTypes, editor, output }) {
  const toolsDiv = document.createElement("div");
  toolsDiv.setAttribute("class", "tools");
  toolsDiv.appendChild(renderGithub());
  const exportHTMLIcon = renderExportHTML();
  toolsDiv.appendChild(exportHTMLIcon);
  toolsDiv.appendChild(renderPermalink(editor));
  toolsDiv.appendChild(renderOutputSelector({
    renderTypes,
    editor,
    output,
    exportHTMLIcon,
  }));
  return { tools: toolsDiv, exportHTMLIcon }
}

function renderTitle() {
  const div = document.createElement("div")
  div.setAttribute("class", "title")
  const h1 = document.createElement("h1");
  h1.innerText = `∇Nabladown.js`;
  div.appendChild(h1);
  return div;
}

function onResize(inOut, input, output) {
  const style = inOut.style;
  if (window.innerWidth >= window.innerHeight) {
    style["flex-direction"] = "row";
    input.style.width = `${window.innerWidth / 2}px`;
    input.style.height = `${window.innerHeight * 0.92}px`;
    output.style.width = `${window.innerWidth / 2}px`;
    output.style.height = `${window.innerHeight * 0.92}px`;
  } else {
    style["flex-direction"] = "column";
    input.style.width = `${100}%`;
    input.style.height = `${window.innerHeight / 2}px`;
    output.style.width = `${100}%`;
    output.style.height = `${window.innerHeight / 2}px`;
  }
}

/**
 * from https://github.com/phuocng/html-dom/blob/master/assets/demo/create-resizable-split-views/index.html
 * @param {DOMNode} leftSide 
 * @param {DOMNode} rightSide 
 * @param {DOMNode} resizer 
 */
function createDraggableReSizer(leftSide, rightSide, resizer) {

  // The current position of mouse
  let x = 0;
  let leftWidth = 0;

  // Handle the mousedown event
  // that's triggered when user drags the resizer
  const mouseDownHandler = function (e) {
    // Get the current mouse position
    x = e.clientX;
    leftWidth = leftSide.getBoundingClientRect().width;

    // Attach the listeners to `document`
    document.addEventListener('mousemove', mouseMoveHandler);
    document.addEventListener('mouseup', mouseUpHandler);
  };

  const mouseMoveHandler = function (e) {
    // How far the mouse has been moved
    const dx = e.clientX - x;

    const newLeftWidth = ((leftWidth + dx) * 100) / resizer.parentNode.getBoundingClientRect().width;
    leftSide.style.width = `${newLeftWidth}%`;

    resizer.style.cursor = 'col-resize';
    document.body.style.cursor = 'col-resize';

    leftSide.style.userSelect = 'none';
    leftSide.style.pointerEvents = 'none';

    rightSide.style.userSelect = 'none';
    rightSide.style.pointerEvents = 'none';
  };

  const mouseUpHandler = function () {
    resizer.style.removeProperty('cursor');
    document.body.style.removeProperty('cursor');

    leftSide.style.removeProperty('user-select');
    leftSide.style.removeProperty('pointer-events');

    rightSide.style.removeProperty('user-select');
    rightSide.style.removeProperty('pointer-events');

    // Remove the handlers of `mousemove` and `mouseup`
    document.removeEventListener('mousemove', mouseMoveHandler);
    document.removeEventListener('mouseup', mouseUpHandler);
  };

  // Attach the handler
  resizer.addEventListener('mousedown', mouseDownHandler);
}

async function renderInputOutput() {
  const inputOutput = document.createElement("div");
  inputOutput.setAttribute("class", "composer");
  const input = document.createElement("div");
  input.setAttribute("class", "input");

  const resizer = document.createElement("div");
  resizer.setAttribute("class", "resizer");

  const output = document.createElement("iframe");
  output.setAttribute("class", "output");
  output.setAttribute("style", "border:none;");
  output.addEventListener("load", () => {
    const scroll = NablaLocalStorage.getItem("outputScroll") || 0;
    output.contentWindow?.scrollTo(0, scroll);
    output.contentWindow?.addEventListener("scroll", () => {
      NablaLocalStorage.setItem("outputScroll", output.contentWindow.scrollY);
    });
  });

  createDraggableReSizer(input, output, resizer);

  inputOutput.appendChild(input)
  inputOutput.appendChild(resizer)
  inputOutput.appendChild(output)

  onResize(inputOutput, input, output);
  window.addEventListener("resize", () => onResize(inputOutput, input, output));
  const editor = await renderEditor(input)
  return { inputOutput, editor, input, output }
}


async function renderUI(renderTypes) {
  const title = renderTitle();
  const { inputOutput, editor, output } = await renderInputOutput();
  const { tools, exportHTMLIcon } = renderToolsUI({ renderTypes, editor, output });
  return { tools, title, inputOutput, editor, exportHTMLIcon, output }
}

function renderLoading() {
  const loadingIcon = document.createElement("div");
  loadingIcon.classList.add("loader")
  loadingIcon.innerHTML = '<svg class="spinner" viewBox="0 0 50 50" xmlns="http://www.w3.org/2000/svg" ><path fill="currentColor" stroke="currentColor" stroke-width="4" stroke-linecap="round" d="M25,5 L25,45 M5,25 L45,25"></path>';
  document.body.appendChild(loadingIcon);
  return {
    UI: loadingIcon,
    disable: () => {
      loadingIcon.classList.remove("loader")
      loadingIcon.classList.add("disabled")
    }
  };
}

//========================================================================================
/*                                                                                      *
 *                                        RENDERS                                       *
 *                                                                                      */
//========================================================================================

const tokenRender = (_, input) => {
  let streamOfTokens = tokenizer(stream(input));
  const listOfTokens = [];
  while (!streamOfTokens.isEmpty()) {
    listOfTokens.push(JSON.stringify(streamOfTokens.head()))
    streamOfTokens = streamOfTokens.tail();
  }
  const container = document.createElement("code");
  container.innerText = listOfTokens.join("\n");
  container.addEventListener("click", () => {
    window.getSelection().selectAllChildren(
      container
    );
  })
  return container;
}

const nablaStrRender = async ast => {
  let content = await renderToString(ast, { isFormatted: true });
  content = `
\`\`\` html
${content.replaceAll("```", "\\`\\`\\`")}
\`\`\`
`;
  return codeRender(parse(content));
};

const astRender = (ast) => {
  let content = JSON.stringify(ast, null, 3);
  if (content.length > 45000) {
    const container = document.createElement("pre");
    container.innerText = content;
    container.addEventListener("click", () => {
      window.getSelection().selectAllChildren(
        container
      );
    })
    return container;
  }
  content = `
\`\`\` json
${content.replaceAll("```", "\\`\\`\\`")}
\`\`\`
`;
  const newAst = parse(content);
  return codeRender(newAst)
    .then(dom => {
      Array(...dom.getElementsByTagName("code")).forEach(code => {
        code.innerHTML = code.innerHTML.replaceAll("\\`\\`\\`", "```")
      })
      return dom;
    });
}

const astViewerRender = ast => {
  // escape "<" so that the AST text cannot close the script tag
  const json = JSON.stringify(JSON.stringify(ast)).replaceAll("<", "\\u003c");
  const container = document.createElement("div");
  // renderFactory writes this as HTML into the output iframe, so the script runs there
  const script = document.createElement("script");
  script.textContent = `
    window.addEventListener("message", e => {
      const widget = document.getElementById("CRACK");
      // any message from the widget means it is ready (it posts null when cross-origin)
      if (e.source !== widget.contentWindow) return;
      widget.contentWindow.postMessage({ json: ${json}, options: { theme: "dark" } }, "*");
    });
  `;
  const widget = document.createElement("iframe");
  widget.setAttribute("src", "https://jsoncrack.com/widget");
  widget.setAttribute("id", "CRACK");
  widget.setAttribute("style", "width: 100%; height: 95vh; border: none;");
  container.appendChild(script);
  container.appendChild(widget);
  return container;
}


//========================================================================================
/*                                                                                      *
 *                                         MAIN                                         *
 *                                                                                      */
//========================================================================================

// Global selectedRender
let selectedRender = () => { }

(async () => {
  const renderTypes = {
    Vanilla: render,
    Math: mathRender,
    Code: codeRender,
    Nabla: nablaRender,
    NablaString: nablaStrRender,
    "Tokens": tokenRender,
    "AST": astRender,
    "AST viewer": astViewerRender
  };

  const loading = renderLoading();

  // render UI
  const {
    tools,
    title,
    inputOutput,
    editor,
    exportHTMLIcon,
    output
  } = await renderUI(renderTypes);
  const root = document.getElementById("root");
  root.appendChild(tools)
  root.appendChild(title)
  root.appendChild(inputOutput)
  editor.setValue(await getInput());

  // setup parse worker
  const maybeParserWorker = getParseWorker();

  // select render
  selectedRender = renderFactory({
    selectedRender: renderTypes[getSelectedRenderName()],
    exportHTMLIcon,
    output
  });
  // first render when worker exists
  maybeParserWorker.map(() => {
    const input = editor.getValue();
    const t = performance.now();
    const ast = parse(input);
    console.log("Parsing first time in ", (performance.now() - t) * 1e-3)
    selectedRender(ast, input)
      .then(() => root.classList.add("loaded"));
  })
  addEditorEventListener({ editor, maybeParserWorker });

  loading.disable()
})();
