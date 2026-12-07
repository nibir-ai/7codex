use super::*;

#[no_mangle]
pub extern "C" fn identity_mark(cx: Value) -> Value {
    node!("svg", {"className": cx.get("svgClassName"), "viewBox": "0 0 64 64", "aria-hidden": "true"}, [
        node!("path", {"fill": "currentColor", "d": "M12 10h44L28 54H13l21-32H4z"}, []),
        node!("path", {"fill": "currentColor", "opacity": ".58", "d": "m48 30 10-16v10L39 54h-7z"}, [])
    ])
}

#[no_mangle]
pub extern "C" fn identity_brand(cx: Value) -> Value {
    node!("span", {"className": "brand"}, [node!(cx.get("mark"), {}, []), node!("span", {}, ["7codex"])])
}

#[no_mangle]
pub extern "C" fn identity_swatches(cx: Value) -> Value {
    node!("div", {"className": "swatches", "role": "group", "aria-label": "Accent color"}, [
        cx.each("rowsObjectKeysColorsAsAccent", |cx| (node!("button", {
            "key": cx.get("k"),
            "type": "button",
            "aria-label": cx.get("buttonAriaLabel"),
            "aria-pressed": cx.get("buttonAriaPressed"),
            "title": cx.get("k"),
            "style": cx.get("buttonStyle"),
            "onClick": cx.get("buttonOnClick")
        }, [
            cx.when("whenValueK", |cx| (node!(cx.get("check"), {"size": 17}, [])).into())
        ])).into())
    ])
}

#[no_mangle]
pub extern "C" fn identity_dial(cx: Value) -> Value {
    node!("canvas", {"className": cx.get("canvasClassName"), "ref": cx.get("ref"), "aria-hidden": "true"}, [])
}
