use super::*;

#[no_mangle]
pub extern "C" fn shelf_order(cx: Value) -> Value {
    node!("div", {
        "ref": cx.get("root"),
        "className": "shelf-order",
        "onBlur": cx.get("shelfOrderOnBlur"),
        "onKeyDown": cx.get("shelfOrderOnKeyDown")
    }, [
        node!("button", {
            "ref": cx.get("trigger"),
            "className": "order-trigger",
            "aria-label": "Sort library",
            "aria-expanded": cx.get("open"),
            "aria-controls": cx.get("id"),
            "onClick": cx.get("orderTriggerOnClick")
        }, [node!("span", {}, ["Sort · ", cx.get("label")])]),
        cx.when("whenOpen", |cx| (node!("div", {
            "className": "order-choices",
            "id": cx.get("id"),
            "role": "group",
            "aria-label": "Library order"
        }, [
            cx.each("rowsOptions", |cx| (node!("button", {
                "key": cx.get("key"),
                "aria-pressed": cx.get("buttonAriaPressed"),
                "onClick": cx.get("buttonOnClick")
            }, [
                cx.get("name"),
                cx.when("whenKeySelected", |cx| (node!(cx.get("check"), {"size": 15}, [])).into())
            ])).into())
        ])).into())
    ])
}
