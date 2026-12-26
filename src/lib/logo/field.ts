// Look at a text field, and follow the caret as someone types.
const pen = document.createElement('canvas').getContext('2d');
export function followField(input, head) {
  let timer;
  function look() {
    const r = input.getBoundingClientRect(), css = getComputedStyle(input);
    pen.font = css.font;
    const inner = r.width - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    const text = Math.min(inner, pen.measureText(input.value.slice(0, input.selectionEnd ?? input.value.length)).width);
    // Overstate the travel a little. A caret moves too few degrees to read otherwise.
    const x = r.left + r.width / 2 + (text / inner - .5) * r.width * (input.value ? 1.5 : .3);
    head.hold(x, r.top + r.height / 2);
    // Let the pointer have the head back once the typing stops.
    clearTimeout(timer); timer = setTimeout(() => head.release(), 2600);
  }
  const off = () => { clearTimeout(timer); head.release(); };
  const events = { focus: look, input: look, keyup: e => /Arrow|Home|End/.test(e.key) && look(), blur: off };
  for (const [k, fn] of Object.entries(events)) input.addEventListener(k, fn);
}
