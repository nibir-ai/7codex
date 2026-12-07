import { createElement, Fragment, type ElementType, type ReactElement, type ReactNode } from "react";

type ScreenModule = { memory: WebAssembly.Memory } & Record<string, (...args: number[]) => number>;
let screens: ScreenModule;
let values: unknown[] = [];
const literals = new Map<number, string>();
const decoder = new TextDecoder();
function remember(value: unknown) {
  values.push(value);
  return values.length - 1;
}
function literal(ptr: number, size: number) {
  // Rust can share prefixes of static strings. Length is part of the key.
  const key = ptr * 65536 + size;
  let text = literals.get(key);
  if (text === undefined) {
    text = decoder.decode(new Uint8Array(screens.memory.buffer, ptr, size));
    literals.set(key, text);
  }
  return text;
}
const dom = {
  number: (value: number) => remember(value),
  string: (ptr: number, len: number) => remember(literal(ptr, len)),
  property: (id: number, ptr: number, len: number) =>
    remember((values[id] as Record<string, unknown>)[literal(ptr, len)]),
  truthy: (id: number) => Number(Boolean(values[id])),
  integer: (id: number) => Number(values[id]),
  length: (id: number) => (values[id] as unknown[]).length,
  item: (id: number, index: number) => remember((values[id] as unknown[])[index]),
  list: (ptr: number, count: number) =>
    remember(Array.from(new Uint32Array(screens.memory.buffer, ptr, count), (id) => values[id])),
  create(tag: number, propsPtr: number, propCount: number, childrenPtr: number, childCount: number) {
    const words = new Uint32Array(screens.memory.buffer, propsPtr, propCount * 3);
    const props: Record<string, unknown> = {};
    for (let i = 0; i < words.length; i += 3) props[literal(words[i], words[i + 1])] = values[words[i + 2]];
    const children = Array.from(
      new Uint32Array(screens.memory.buffer, childrenPtr, childCount),
      (id) => values[id] as ReactNode,
    );
    const type = values[tag] === "#fragment" ? Fragment : (values[tag] as ElementType);
    return remember(createElement(type, props, ...children));
  },
};

export async function loadScreens() {
  const response = await fetch("/screens.wasm");
  if (!response.ok) throw Error("The reader screens could not load.");
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), { dom });
  screens = instance.exports as ScreenModule;
}

export function renderScreen(name: string, bindings: object): ReactElement {
  const previous = values;
  values = [false, true, bindings];
  try {
    return values[screens[name](2)] as ReactElement;
  } finally {
    values = previous;
  }
}

export function guideTransition(step: number, event: number) {
  return screens.guide_transition(step, event);
}
