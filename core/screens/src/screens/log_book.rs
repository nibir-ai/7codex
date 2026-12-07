use super::*;

#[no_mangle]
pub extern "C" fn log_book_book_carousel(cx: Value) -> Value {
    node!("#fragment", {}, [
    cx.when("whenMultiple", |cx| (node!("button", {"className": "log-search-button", "aria-label": "Search your books", "onClick": cx.get("find")}, [
        node!(cx.get("search"), {"size": 19}, []),
        node!("span", {}, ["Search your books"]),
        node!("small", {}, [cx.get("booksLength")])
    ])).into()),
    node!("div", {
        "className": cx.get("bookSelectionClassName"),
        "ref": cx.get("lane"),
        "role": "region",
        "aria-label": "Book selection",
        "aria-roledescription": cx.get("bookSelectionAriaRoledescription"),
        "tabIndex": cx.get("bookSelectionTabIndex"),
        "onScroll": cx.get("syncPosition"),
        "onWheel": cx.get("bookSelectionOnWheel"),
        "onKeyDown": cx.get("bookSelectionOnKeyDown"),
        "onPointerDown": cx.get("bookSelectionOnPointerDown"),
        "onPointerMove": cx.get("bookSelectionOnPointerMove"),
        "onPointerUp": cx.get("bookSelectionOnPointerUp"),
        "onPointerCancel": cx.get("bookSelectionOnPointerCancel")
    }, [
        cx.each("rowsBooks", |cx| (node!("article", {
            "key": cx.get("bookIsbn"),
            "className": cx.get("articleClassName"),
            "aria-hidden": cx.get("articleAriaHidden"),
            "role": "group",
            "aria-roledescription": cx.get("articleAriaRoledescription"),
            "aria-label": cx.get("bookTitle")
        }, [
            cx.when("whenMultipleMathAbsIIndex3", |cx| (node!("#fragment", {}, [
                node!("div", {"className": "log-cover"}, [
                    node!(cx.get("cover"), {"book": cx.get("book"), "lazy": cx.get("coverLazy")}, [])
                ]),
                node!("div", {"className": "log-book-copy"}, [
                    node!("h3", {}, [cx.get("bookTitle")]),
                    node!("p", {}, [cx.get("bookAuthor")]),
                    node!("small", {}, [
                        cx.choice("ifLoggedIncludesBookIsbn", |cx| (node!("#fragment", {}, [node!(cx.get("check"), {"size": 13}, []), "Logged this day"])).into(), |cx| (cx.choice("ifBookCurrentPage", |cx| (node!("#fragment", {}, [
                            node!(cx.get("bookmark"), {"size": 13}, []),
                            "Page ",
                            cx.get("bookCurrentPage"),
                            cx.get("fragmentText")
                        ])).into(), |cx| (cx.get("bookStatus")).into())).into())
                    ])
                ])
            ])).into())
        ])).into())
    ]),
    cx.when("whenMultiple2", |cx| (node!("div", {"className": "log-controls"}, [
        node!("span", {"className": "log-position", "aria-live": "polite", "aria-atomic": "true"}, [
            cx.get("logPositionText"),
            " ",
            node!("span", {}, ["of ", cx.get("booksLength")]),
            node!("span", {"className": "sr-only"}, [" · ", cx.get("selectedTitle")])
        ]),
        node!("span", {"className": "swipe-hint"}, ["Swipe to choose"])
    ])).into())
])
}

#[no_mangle]
pub extern "C" fn log_book_picker(cx: Value) -> Value {
    node!("div", {"className": "log-finder", "onKeyDown": cx.get("logFinderOnKeyDown")}, [
        node!("button", {"className": "quiet", "onClick": cx.get("quietOnClick")}, ["Back to cards"]),
        node!(cx.get("bookPicker"), {
            "autoFocus": true,
            "heading": "Search your books",
            "books": cx.get("books"),
            "pick": cx.get("bookPickerPick")
        }, [])
    ])
}

#[no_mangle]
pub extern "C" fn reading_log_sheet(cx: Value) -> Value {
    node!("div", {"className": "reading-log-sheet"}, [
        node!("div", {"className": "log-date"}, [
            node!(cx.get("calendarDays"), {"size": 14}, []),
            node!("time", {"dateTime": cx.get("day")}, [cx.get("timeText")])
        ]),
        node!("h2", {"id": "dialog-title"}, ["Reading log"]),
        cx.choice("ifSelected", |cx| (node!("#fragment", {}, [
            node!(cx.get("bookCarousel"), {
                "books": cx.get("books"),
                "selected": cx.get("selected"),
                "logged": cx.get("logged"),
                "select": cx.get("setId"),
                "find": cx.get("bookCarouselFind")
            }, []),
            cx.when("whenError", |cx| (node!("p", {"role": "alert", "className": "notice"}, [cx.get("error")])).into()),
            node!("button", {
                "className": cx.get("buttonClassName"),
                "disabled": cx.get("busy"),
                "onClick": cx.get("buttonOnClick")
            }, [
                cx.choice("ifDone", |cx| (node!(cx.get("minus"), {}, [])).into(), |cx| (node!(cx.get("check"), {}, [])).into()),
                cx.get("buttonText")
            ])
        ])).into(), |cx| (node!("#fragment", {}, [
            node!("p", {"className": "lead"}, ["Save a book to log a reading day."]),
            node!("button", {"className": "primary", "onClick": cx.get("scan")}, [node!(cx.get("scanLine"), {}, []), "Scan a book"])
        ])).into())
    ])
}
