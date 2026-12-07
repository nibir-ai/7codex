use super::*;

#[no_mangle]
pub extern "C" fn ui_dialog(cx: Value) -> Value {
    node!("dialog", {
        "ref": cx.get("ref"),
        "aria-labelledby": "dialog-title",
        "className": cx.get("dialogClassName"),
        "onCancel": cx.get("dialogOnCancel"),
        "onClick": cx.get("dialogOnClick")
    }, [
        node!("div", {
            "className": "sheet-grip",
            "aria-hidden": "true",
            "onPointerDown": cx.get("sheetGripOnPointerDown"),
            "onPointerMove": cx.get("sheetGripOnPointerMove"),
            "onPointerUp": cx.get("sheetGripOnPointerUp"),
            "onPointerCancel": cx.get("sheetGripOnPointerCancel")
        }, [node!("i", {}, [])]),
        node!("button", {"className": "close icon-button", "aria-label": "Close dialog", "onClick": cx.get("dismiss")}, [node!(cx.get("x"), {"size": 19}, [])]),
        cx.get("children")
    ])
}

#[no_mangle]
pub extern "C" fn ui_cover(cx: Value) -> Value {
    node!("img", {
    "className": "cover",
    "src": cx.get("bookCover"),
    "alt": "",
    "loading": cx.get("coverLoading"),
    "draggable": "false",
    "onError": cx.get("coverOnError")
}, [])
}

#[no_mangle]
pub extern "C" fn ui_letterpress_cover(cx: Value) -> Value {
    node!("div", {"className": cx.get("divClassName")}, [
        node!(cx.get("bookOpen"), {}, []),
        node!("b", {}, [cx.get("bookTitle")]),
        node!("small", {}, [cx.get("bookAuthor")])
    ])
}

#[no_mangle]
pub extern "C" fn ui_book_card(cx: Value) -> Value {
    node!("button", {
        "className": "book-card",
        "onClick": cx.get("bookCardOnClick"),
        "aria-label": cx.get("bookCardAriaLabel")
    }, [
        node!("div", {"className": cx.get("divClassName")}, [node!(cx.get("cover"), {"book": cx.get("book")}, [])]),
        node!("div", {"className": "book-caption"}, [
            node!("span", {"className": "genre"}, [cx.get("genreText")]),
            node!("h3", {}, [cx.get("bookTitle")]),
            node!("p", {}, [cx.get("bookAuthor")])
        ])
    ])
}

#[no_mangle]
pub extern "C" fn ui_empty(cx: Value) -> Value {
    node!("div", {"className": "empty"}, [
        node!("span", {}, [cx.get("icon")]),
        node!("h3", {}, [cx.get("heading")]),
        node!("div", {"className": "empty-body"}, [cx.get("children")])
    ])
}
