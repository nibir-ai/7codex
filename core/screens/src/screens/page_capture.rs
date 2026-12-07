use super::*;

#[no_mangle]
pub extern "C" fn page_capture(cx: Value) -> Value {
    node!("div", {"className": "page-capture", "ref": cx.get("panel")}, [
        node!("video", {
            "muted": true,
            "autoPlay": true,
            "playsInline": true,
            "ref": cx.get("video"),
            "aria-label": "Book page camera preview",
            "className": cx.get("bookPageCameraPreviewClassName")
        }, []),
        cx.choice("ifError", |cx| (node!("p", {"className": "notice", "role": "alert"}, [cx.get("error")])).into(), |cx| (node!("#fragment", {}, [
            node!("div", {"className": "segmented"}, [
                cx.each("rowsTrueFalse", |cx| (node!("button", {
                    "type": "button",
                    "key": cx.get("buttonKey"),
                    "aria-pressed": cx.get("buttonAriaPressed"),
                    "onClick": cx.get("buttonOnClick")
                }, [cx.get("buttonText")])).into())
            ]),
            node!("button", {
                "type": "button",
                "className": "primary",
                "disabled": cx.get("primaryDisabled"),
                "onClick": cx.get("primaryOnClick")
            }, [node!(cx.get("camera"), {}, []), "Capture page"])
        ])).into()),
        node!("button", {"type": "button", "className": "quiet", "onClick": cx.get("cancel")}, ["Cancel camera"])
    ])
}
