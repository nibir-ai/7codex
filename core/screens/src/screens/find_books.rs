use super::*;

#[no_mangle]
pub extern "C" fn find_books_book_results(cx: Value) -> Value {
    node!("section", {"className": "finder-group"}, [
        cx.when("whenHeading", |cx| (node!("h3", {}, [cx.get("heading")])).into()),
        node!("div", {"className": "search-results"}, [
            cx.each("rowsBooksSlice0Limit", |cx| (node!("button", {
                "data-result-isbn": cx.get("bookIsbn"),
                "key": cx.get("bookIsbn"),
                "onClick": cx.get("buttonOnClick")
            }, [
                node!("span", {"className": "thumb"}, [node!(cx.get("cover"), {"book": cx.get("book")}, [])]),
                node!("span", {"className": "result-copy"}, [
                    node!("b", {}, [cx.get("bookTitle")]),
                    node!("small", {}, [cx.get("bookAuthor")]),
                    node!("small", {"className": "edition-line"}, [cx.get("editionLineText")])
                ])
            ])).into())
        ]),
        cx.when("whenBooksLengthLimit", |cx| (node!("button", {"className": "quiet", "onClick": cx.get("quietOnClick")}, ["Show more books"])).into())
    ])
}

#[no_mangle]
pub extern "C" fn find_books_book_picker(cx: Value) -> Value {
    node!(
        "#fragment",
        {},
        [
            node!("h2", {"id": "dialog-title"}, [cx.get("heading")]),
            node!("label", {"className": "shelf-search"}, [
                node!(cx.get("search"), {}, []),
                node!("input", {
                    "type": "search",
                    "autoFocus": cx.get("autoFocus"),
                    "aria-label": "Filter books",
                    "placeholder": "Title, author or ISBN",
                    "value": cx.get("query"),
                    "maxLength": 160,
                    "onChange": cx.get("filterBooksOnChange")
                }, [])
            ]),
            node!(cx.get("bookResults"), {
        "books": cx.get("matches"),
        "pick": cx.get("bookResultsPick"),
        "label": cx.get("bookResultsLabel")
    }, []),
            cx.when("whenMatchesLength", |_cx| {
                (node!("p", {"className": "notice"}, ["No books match this search."])).into()
            })
        ]
    )
}

#[no_mangle]
pub extern "C" fn book_search(cx: Value) -> Value {
    node!("div", {"ref": cx.get("body")}, [
        node!("div", {"className": "dialog-icon"}, [node!(cx.get("search"), {}, [])]),
        node!("h2", {"id": "dialog-title"}, ["Find a book"]),
        node!("form", {"onSubmit": cx.get("formOnSubmit")}, [
            node!("label", {}, [
                "Title, author or ISBN",
                node!("input", {
                    "type": "search",
                    "autoFocus": cx.get("inputAutoFocus"),
                    "value": cx.get("query"),
                    "maxLength": 160,
                    "placeholder": "Search your library and catalog",
                    "onChange": cx.get("inputOnChange")
                }, [])
            ]),
            cx.when("whenCode", |cx| (node!("button", {"className": "secondary full"}, [node!(cx.get("keyboard"), {}, []), "Open this ISBN"])).into())
        ]),
        node!(cx.get("bookResults"), {
            "heading": "On your shelf",
            "sizes": cx.get("viewSizes"),
            "books": cx.get("saved"),
            "pick": cx.get("openResult"),
            "label": cx.get("bookResultsLabel")
        }, []),
        node!(cx.get("bookResults"), {
            "heading": "Available offline",
            "sizes": cx.get("viewSizes"),
            "books": cx.get("bundled"),
            "pick": cx.get("openResult"),
            "label": cx.get("bookResultsLabel2")
        }, []),
        cx.when("whenBusy", |cx| (node!("p", {"className": "finder-hint", "role": "status"}, [
            node!(cx.get("loaderCircle"), {"size": 14, "className": "spin"}, []),
            " Searching catalog…"
        ])).into()),
        cx.when("whenError", |cx| (node!("#fragment", {}, [
            node!("p", {"className": "notice", "role": "alert"}, [cx.get("error")]),
            node!("button", {"className": "secondary full", "onClick": cx.get("secondaryFullOnClick")}, [node!(cx.get("globe2"), {}, []), "Retry catalog search"])
        ])).into()),
        node!(cx.get("bookResults"), {
            "heading": cx.get("bookResultsHeading"),
            "sizes": cx.get("viewSizes"),
            "books": cx.get("remote"),
            "pick": cx.get("bookResultsPick"),
            "label": cx.get("bookResultsLabel3")
        }, []),
        cx.when("whenOnlineRemoteLengthBundledLength", |cx| (node!("p", {"className": "notice", "role": "status"}, [cx.get("noticeText")])).into()),
        cx.when("whenKeyLength1LocalSizeBundled", |_cx| (node!("p", {"className": "finder-hint"}, ["No matches on this device."])).into()),
        node!("button", {"className": "quiet full", "onClick": cx.get("quietFullOnClick")}, [node!(cx.get("scanLine"), {}, []), "Look up an ISBN"])
    ])
}
