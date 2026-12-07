use super::*;

#[no_mangle]
pub extern "C" fn isbn_scanner(cx: Value) -> Value {
    node!("#fragment", {}, [
    node!("div", {"className": "dialog-icon"}, [node!(cx.get("scanBarcode"), {}, [])]),
    node!("h2", {"id": "dialog-title"}, ["Scan a book"]),
    node!("p", {"className": "lead"}, ["Find an edition by the ISBN on its back cover."]),
    cx.choice("ifMissing", |cx| (node!("form", {"onSubmit": cx.get("formOnSubmit")}, [
        node!("p", {"className": "notice"}, [cx.get("info")]),
        node!("label", {}, [
            "Book title",
            node!("input", {
                "required": true,
                "maxLength": 250,
                "value": cx.get("manualTitle"),
                "onChange": cx.get("inputOnChange")
            }, [])
        ]),
        node!("label", {}, [
            "Author",
            node!("input", {
                "required": true,
                "maxLength": 200,
                "value": cx.get("manualAuthor"),
                "onChange": cx.get("inputOnChange2")
            }, [])
        ]),
        node!("label", {}, [
            "Summary (optional)",
            node!("textarea", {"value": cx.get("manualSummary"), "onChange": cx.get("textareaOnChange")}, [])
        ]),
        node!("button", {"className": "primary", "disabled": cx.get("primaryDisabled")}, ["Continue"])
    ])).into(), |cx| (node!("#fragment", {}, [
        node!("div", {"className": "segmented"}, [
            node!("button", {
                "disabled": cx.get("busy"),
                "aria-pressed": cx.get("buttonAriaPressed"),
                "onClick": cx.get("buttonOnClick")
            }, [node!(cx.get("camera"), {}, []), "Camera"]),
            node!("button", {
                "disabled": cx.get("busy"),
                "aria-pressed": cx.get("buttonAriaPressed2"),
                "onClick": cx.get("buttonOnClick2")
            }, [node!(cx.get("keyboard"), {}, []), "Type ISBN"])
        ]),
        cx.choice("ifModeCamera", |cx| (node!("#fragment", {}, [
            cx.when("whenAndroidReader", |cx| (node!("div", {"className": cx.get("divClassName"), "onClick": cx.get("divOnClick")}, [
                node!("video", {
                    "ref": cx.get("video"),
                    "aria-label": "Barcode camera preview",
                    "muted": true,
                    "playsInline": true,
                    "autoPlay": true
                }, []),
                node!("div", {"className": "target"}, [node!(cx.get("scanBarcode"), {"size": 52}, [])])
            ])).into()),
            cx.when("whenLiveTapFocus", |_cx| (node!("p", {"className": "camera-hint"}, ["Tap the barcode to focus."])).into()),
            node!("div", {"className": "button-row"}, [
                node!("button", {"className": "secondary", "disabled": cx.get("busy"), "onClick": cx.get("secondaryOnClick")}, [node!(cx.get("imagePlus"), {}, []), "Barcode photo"]),
                cx.when("whenLive", |cx| (node!("button", {"className": "quiet", "disabled": cx.get("busy"), "onClick": cx.get("quietOnClick")}, [node!(cx.get("refreshCw"), {}, []), "Retry camera"])).into())
            ]),
            node!("input", {
                "ref": cx.get("upload"),
                "hidden": true,
                "type": "file",
                "accept": "image/*",
                "onChange": cx.get("inputOnChange")
            }, [])
        ])).into(), |cx| (node!("form", {"onSubmit": cx.get("formOnSubmit")}, [
            node!("label", {}, [
                "ISBN",
                node!("input", {
                    "autoFocus": true,
                    "autoComplete": "off",
                    "maxLength": 32,
                    "placeholder": "978-0-593-65288-6",
                    "value": cx.get("isbnText"),
                    "onChange": cx.get("inputOnChange")
                }, [])
            ]),
            node!("button", {"className": "primary", "disabled": cx.get("busy")}, ["Find book"])
        ])).into()),
        cx.when("whenBusy", |cx| (node!("p", {"className": "notice", "role": "status"}, [
            node!(cx.get("loaderCircle"), {"className": "spin"}, []),
            " Looking up ",
            cx.get("isbnText"),
            "…"
        ])).into()),
        cx.when("whenInfo", |cx| (node!("p", {"className": "notice", "role": "status"}, [cx.get("info")])).into())
    ])).into())
])
}
