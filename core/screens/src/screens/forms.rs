use super::*;

#[no_mangle]
pub extern "C" fn forms_book_form(cx: Value) -> Value {
    node!("#fragment", {}, [
    node!("div", {"className": "detail-head"}, [
        node!("div", {"className": cx.get("divClassName")}, [node!(cx.get("cover"), {"book": cx.get("book")}, [])]),
        node!("div", {}, [
            node!("span", {"className": "eyebrow"}, [cx.get("eyebrowText")]),
            node!("h2", {"id": "dialog-title"}, [cx.get("bookTitle")]),
            node!("p", {}, [cx.get("pText")]),
            node!("small", {}, ["ISBN ", cx.get("bookIsbn")])
        ])
    ]),
    cx.when("whenMatch", |cx| (node!("div", {"className": "taste-match"}, [
        node!("b", {"style": cx.get("bStyle")}, [cx.get("matchPercent"), node!("small", {}, ["%"])]),
        node!("div", {}, [
            node!("strong", {}, ["Estimated taste match"]),
            node!("p", {}, [cx.get("matchReason")]),
            node!("small", {}, [
                "Based on ",
                cx.get("matchCount"),
                " books in your reading history"
            ])
        ])
    ])).into()),
    cx.when("whenEntry", |cx| (node!("div", {"className": "segmented"}, [
        node!("button", {"aria-pressed": cx.get("buttonAriaPressed"), "onClick": cx.get("buttonOnClick")}, [node!(cx.get("libraryBig"), {}, []), "Book details"]),
        node!("button", {"aria-pressed": cx.get("buttonAriaPressed2"), "onClick": cx.get("buttonOnClick2")}, [
            node!(cx.get("notebookPen"), {}, []),
            "Notes (",
            cx.get("notesLength"),
            ")"
        ])
    ])).into()),
    cx.choice("ifTabBook", |cx| (node!("#fragment", {}, [
        node!("p", {"className": "summary"}, [cx.get("summaryText")]),
        cx.when("whenMetadataSummary", |cx| (node!("button", {"className": "quiet", "disabled": cx.get("looking"), "onClick": cx.get("quietOnClick")}, [cx.get("quietText")])).into()),
        cx.when("whenLookupMessage", |cx| (node!("p", {"className": "notice", "role": "status"}, [cx.get("lookupMessage")])).into()),
        cx.when("whenMetadataSource", |cx| (node!("small", {"className": "source"}, ["Book details from ", cx.get("metadataSource")])).into()),
        node!("fieldset", {}, [
            node!("legend", {}, ["Ownership"]),
            node!("div", {"className": "choice-grid"}, [
                node!("button", {"aria-pressed": cx.get("owned"), "onClick": cx.get("buttonOnClick")}, [
                    node!(cx.get("bookCheck"), {}, []),
                    "I own it",
                    cx.when("whenOwned", |cx| (node!(cx.get("check"), {"className": "choice-check"}, [])).into())
                ]),
                node!("button", {"aria-pressed": cx.get("buttonAriaPressed"), "onClick": cx.get("buttonOnClick2")}, [
                    node!(cx.get("bookmark"), {}, []),
                    "I don’t own it",
                    cx.when("whenOwned2", |cx| (node!(cx.get("check"), {"className": "choice-check"}, [])).into())
                ])
            ])
        ]),
        cx.when("whenOwned3", |cx| (node!("#fragment", {}, [
            node!("fieldset", {}, [
                node!("legend", {}, ["Plan to buy it?"]),
                node!("div", {"className": "segmented"}, [
                    cx.each("rowsTrueFalse", |cx| (node!("button", {
                        "key": cx.get("buttonKey"),
                        "aria-pressed": cx.get("buttonAriaPressed"),
                        "onClick": cx.get("buttonOnClick")
                    }, [cx.get("buttonText")])).into())
                ])
            ]),
            cx.when("whenWant", |cx| (node!("label", {}, [
                "Purchase priority",
                " ",
                node!("small", {}, [cx.get("smallText"), " ", "· ", cx.get("priority"), "/5"]),
                node!("input", {
                    "type": "range",
                    "min": 1,
                    "max": 5,
                    "value": cx.get("priority"),
                    "onChange": cx.get("inputOnChange")
                }, [])
            ])).into())
        ])).into()),
        node!("fieldset", {}, [
            node!("legend", {}, ["Reading status"]),
            node!("div", {"className": "segmented"}, [
                cx.each("rowsUnreadReadingFinishedAsStatus", |cx| (node!("button", {
                    "key": cx.get("s"),
                    "aria-pressed": cx.get("buttonAriaPressed"),
                    "onClick": cx.get("buttonOnClick")
                }, [cx.get("s")])).into())
            ])
        ]),
        node!("fieldset", {}, [
            node!("legend", {}, ["Your reading taste"]),
            node!("div", {"className": "segmented"}, [
                cx.each("reactions", |choice| node!("button", {
                    "key": choice.get("label"), "aria-pressed": choice.get("pressed"), "onClick": choice.get("choose")
                }, [choice.get("label")]))
            ])
        ]),
        node!("details", {"className": "progress-fields"}, [
            node!("summary", {}, ["Reading progress ", node!("span", {}, [cx.get("spanText")])]),
            node!("div", {"className": "page-fields"}, [
                node!("label", {}, [
                    "Current page",
                    node!("input", {
                        "type": "number",
                        "inputMode": "numeric",
                        "min": "0",
                        "max": cx.get("inputMax"),
                        "value": cx.get("page"),
                        "placeholder": "0",
                        "onChange": cx.get("inputOnChange")
                    }, [])
                ]),
                node!("label", {}, [
                    "Total pages",
                    node!("input", {
                        "type": "number",
                        "inputMode": "numeric",
                        "min": "1",
                        "max": "99999",
                        "value": cx.get("total"),
                        "placeholder": "Optional",
                        "onChange": cx.get("inputOnChange2")
                    }, [])
                ])
            ]),
            node!("small", {}, ["Moving your bookmark forward logs today as a reading day."])
        ]),
        node!("details", {
            "className": "reason-fields",
            "key": cx.get("reasonFieldsKey"),
            "open": cx.get("reasonFieldsOpen")
        }, [
            node!("summary", {}, ["Why I saved this book"]),
            node!("label", {}, [
                node!("span", {"className": "sr-only"}, ["Why I saved this book"]),
                node!("textarea", {
                    "rows": 2,
                    "maxLength": 600,
                    "value": cx.get("reason"),
                    "onChange": cx.get("textareaOnChange"),
                    "placeholder": "Who recommended it? What caught your eye?"
                }, [])
            ])
        ]),
        cx.when("whenError", |cx| (node!("p", {"role": "alert", "className": "notice"}, [cx.get("error")])).into()),
        node!("button", {
            "className": "primary full",
            "disabled": cx.get("busy"),
            "onClick": cx.get("primaryFullOnClick")
        }, [node!(cx.get("save"), {}, []), cx.get("primaryFullText")]),
        cx.when("whenEntry", |cx| (cx.choice("ifConfirmRemove", |cx| (node!("div", {"className": "removal"}, [
            node!("p", {}, ["Remove this book, its notes and its reading logs?"]),
            node!("div", {"className": "button-row"}, [
                node!("button", {"className": "danger", "disabled": cx.get("busy"), "onClick": cx.get("dangerOnClick")}, ["Remove book"]),
                node!("button", {"className": "secondary", "onClick": cx.get("secondaryOnClick")}, ["Keep book"])
            ])
        ])).into(), |cx| (node!("button", {"className": "remove-link", "onClick": cx.get("removeLinkOnClick")}, ["Remove from library"])).into())).into())
    ])).into(), |cx| (node!(cx.get("noteForm"), {
        "isbn": cx.get("bookIsbn"),
        "notes": cx.get("notes"),
        "noteId": cx.get("noteId"),
        "drafts": cx.get("drafts"),
        "save": cx.get("addNote"),
        "remove": cx.get("removeNote")
    }, [])).into())
])
}

#[no_mangle]
pub extern "C" fn forms_bookmark_editor(cx: Value) -> Value {
    node!(
        "#fragment",
        {},
        [
            node!("div", {"className": "dialog-icon"}, [node!(cx.get("bookmark"), {}, [])]),
            node!("h2", {"id": "dialog-title"}, ["Update bookmark"]),
            node!("div", {"className": "bookmark-edition"}, [
                node!("span", {"className": "thumb"}, [node!(cx.get("cover"), {"book": cx.get("book")}, [])]),
                node!("div", {}, [
                    node!("strong", {}, [cx.get("bookTitle")]),
                    node!("small", {}, [cx.get("bookAuthor")])
                ])
            ]),
            node!("form", {"onSubmit": cx.get("formOnSubmit")}, [
                node!("div", {"className": "page-fields"}, [
                    node!("label", {}, [
                        "Current page",
                        node!("input", {
                            "autoFocus": true,
                            "type": "number",
                            "inputMode": "numeric",
                            "min": "0",
                            "max": cx.get("inputMax"),
                            "required": true,
                            "value": cx.get("page"),
                            "onFocus": cx.get("inputOnFocus"),
                            "onChange": cx.get("inputOnChange")
                        }, [])
                    ]),
                    node!("label", {}, [
                        "Total pages",
                        node!("input", {
                            "type": "number",
                            "inputMode": "numeric",
                            "min": "1",
                            "max": "99999",
                            "value": cx.get("total"),
                            "placeholder": "Optional",
                            "onChange": cx.get("inputOnChange2")
                        }, [])
                    ])
                ]),
                node!("p", {"className": "field-hint"}, [cx.get("fieldHintText")]),
                cx.when("whenError", |cx| (node!("p", {"role": "alert", "className": "notice"}, [cx.get("error")])).into()),
                node!("button", {"className": "primary full", "disabled": cx.get("primaryFullDisabled")}, [node!(cx.get("bookmark"), {}, []), cx.get("primaryFullText")])
            ])
        ]
    )
}

#[no_mangle]
pub extern "C" fn forms_note_form(cx: Value) -> Value {
    node!("#fragment", {}, [
    cx.when("whenPinnedEditing", |cx| (node!("div", {"className": "note-location"}, [
        node!("h3", {}, ["Saved note"]),
        node!("button", {"className": "quiet", "onClick": cx.get("quietOnClick")}, ["All notes "])
    ])).into()),
    cx.when("whenPinnedEditing2", |cx| (node!("form", {"onSubmit": cx.get("formOnSubmit")}, [
        node!("label", {}, [
            cx.get("labelText"),
            node!("textarea", {
                "ref": cx.get("composer"),
                "disabled": cx.get("busy"),
                "maxLength": 12000,
                "placeholder": "A line worth keeping…",
                "value": cx.get("text"),
                "onChange": cx.get("textareaOnChange")
            }, [])
        ]),
        node!("label", {"className": "note-page-field"}, [
            "Page number ",
            node!("small", {}, ["Optional"]),
            node!("input", {
                "type": "number",
                "min": "1",
                "max": "99999",
                "inputMode": "numeric",
                "disabled": cx.get("busy"),
                "value": cx.get("page"),
                "onChange": cx.get("notePageNumberOnChange"),
                "aria-label": "Note page number"
            }, [])
        ]),
        cx.when("whenPhoto", |cx| (node!("div", {"className": "photo-preview"}, [
            node!("img", {"src": cx.get("photo"), "alt": "Page ready to attach"}, []),
            node!("button", {
                "type": "button",
                "className": "icon-button",
                "aria-label": "Remove attachment",
                "onClick": cx.get("iconButtonOnClick")
            }, [node!(cx.get("x"), {}, [])])
        ])).into()),
        node!("div", {"className": "note-tools"}, [
            node!("button", {
                "type": "button",
                "className": "icon-button",
                "disabled": cx.get("busy"),
                "aria-label": "Choose an emoji",
                "aria-expanded": cx.get("emoji"),
                "onClick": cx.get("iconButtonOnClick")
            }, [node!(cx.get("smile"), {}, [])]),
            node!("button", {
                "type": "button",
                "className": "quiet",
                "disabled": cx.get("loading"),
                "onClick": cx.get("quietOnClick")
            }, [node!(cx.get("camera"), {}, []), "Scan page"]),
            node!("button", {
                "type": "button",
                "className": "quiet",
                "disabled": cx.get("loading"),
                "onClick": cx.get("quietOnClick2")
            }, [node!(cx.get("imagePlus"), {}, []), "Photo"])
        ]),
        cx.when("whenEmoji", |cx| (node!("div", {"className": "emojis"}, [
            cx.each("rows", |cx| (node!("button", {"type": "button", "key": cx.get("v"), "onClick": cx.get("buttonOnClick")}, [cx.get("v")])).into())
        ])).into()),
        cx.when("whenCapturing", |cx| (node!(cx.get("pageCapture"), {"cancel": cx.get("pageCaptureCancel"), "attach": cx.get("pageCaptureAttach")}, [])).into()),
        node!("input", {
            "ref": cx.get("file"),
            "type": "file",
            "hidden": true,
            "accept": "image/*",
            "onChange": cx.get("inputOnChange")
        }, []),
        cx.when("whenError", |cx| (node!("p", {"role": "alert", "className": "notice"}, [cx.get("error")])).into()),
        node!("button", {"className": "primary full", "disabled": cx.get("primaryFullDisabled")}, [cx.get("primaryFullText")]),
        cx.when("whenEditing", |cx| (node!("button", {
            "type": "button",
            "className": "quiet full",
            "disabled": cx.get("quietFullDisabled"),
            "onClick": cx.get("reset")
        }, ["Cancel editing"])).into())
    ])).into()),
    cx.when("whenPinnedEditingError", |cx| (node!("p", {"className": "notice", "role": "alert"}, [cx.get("error")])).into()),
    cx.each("rowsPinnedEditingPinnedNotes", |cx| (node!("article", {"className": "note", "key": cx.get("nId")}, [
        node!("small", {}, [
            cx.get("smallText"),
            cx.when("whenNPage", |cx| (node!("span", {"className": "note-page"}, ["Page ", cx.get("nPage")])).into())
        ]),
        cx.when("whenNText", |cx| (node!("p", {}, [cx.get("nText")])).into()),
        cx.when("whenNPhoto", |cx| (node!("img", {"src": cx.get("nPhoto"), "alt": "Saved book page"}, [])).into()),
        node!("div", {"className": "note-tools note-actions"}, [
            cx.choice("ifDeletingNId", |cx| (node!("#fragment", {}, [
                node!("span", {}, ["Delete this note?"]),
                node!("button", {"className": "quiet", "disabled": cx.get("busy"), "onClick": cx.get("quietOnClick")}, ["Keep note"]),
                node!("button", {"className": "remove-link", "disabled": cx.get("busy"), "onClick": cx.get("removeLinkOnClick")}, ["Confirm delete"])
            ])).into(), |cx| (node!("#fragment", {}, [
                node!("button", {"className": "quiet", "disabled": cx.get("quietDisabled"), "onClick": cx.get("quietOnClick")}, [node!(cx.get("pencil"), {"size": 15}, []), "Edit note"]),
                node!("button", {"className": "quiet", "disabled": cx.get("quietDisabled2"), "onClick": cx.get("quietOnClick2")}, [node!(cx.get("trash2"), {"size": 15}, []), "Delete note"])
            ])).into())
        ])
    ])).into())
])
}
