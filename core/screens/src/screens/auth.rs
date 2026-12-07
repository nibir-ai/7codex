use super::*;

#[no_mangle]
pub extern "C" fn auth_google(_cx: Value) -> Value {
    node!("svg", {"aria-hidden": "true", "viewBox": "0 0 24 24", "width": "19", "height": "19"}, [
        node!("path", {
            "fill": "#4285f4",
            "d": "M21.6 12.2c0-.7 0-1.4-.2-2H12V14h5.4a4.7 4.7 0 0 1-2 3.1v2.5h3.2c1.9-1.8 3-4.3 3-7.4Z"
        }, []),
        node!("path", {
            "fill": "#34a853",
            "d": "M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 .9-3.4.9-2.6 0-4.9-1.8-5.7-4.2H3v2.6A10 10 0 0 0 12 22Z"
        }, []),
        node!("path", {"fill": "#fbbc05", "d": "M6.3 13.8a6 6 0 0 1 0-3.6V7.6H3a10 10 0 0 0 0 8.8z"}, []),
        node!("path", {
            "fill": "#ea4335",
            "d": "M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.8A9.7 9.7 0 0 0 12 2a10 10 0 0 0-9 5.6l3.3 2.6A6 6 0 0 1 12 6Z"
        }, [])
    ])
}

#[no_mangle]
pub extern "C" fn auth_email_sent(cx: Value) -> Value {
    node!("div", {"className": "auth-fields sent"}, [
        node!("div", {"className": "large-glyph"}, [node!(cx.get("mail"), {}, [])]),
        node!("h1", {}, ["Check your inbox."]),
        node!("p", {}, [
            "Open the ",
            cx.get("pText"),
            " link sent to ",
            node!("strong", {}, [cx.get("email")]),
            " on this device."
        ]),
        node!("button", {"className": "secondary full", "onClick": cx.get("secondaryFullOnClick")}, ["Back to log in"])
    ])
}

#[no_mangle]
pub extern "C" fn auth_fields(cx: Value) -> Value {
    node!("div", {"className": "auth-fields"}, [
        node!("h1", {}, [cx.get("h1Text")]),
        node!("p", {"className": "intro-copy"}, [cx.get("introCopyText")]),
        cx.when("whenDeviceResetRecovery", |cx| (node!("#fragment", {}, [
            node!("button", {"className": "google full", "disabled": cx.get("busy"), "onClick": cx.get("googleFullOnClick")}, [node!(cx.get("google"), {}, []), "Continue with Google"]),
            node!("div", {"className": "divider"}, [node!("span", {}, []), "or use email", node!("span", {}, [])])
        ])).into()),
        node!("form", {"onSubmit": cx.get("submit")}, [
            cx.when("whenCreatingDevice", |cx| (node!("label", {}, [
                "Reader name",
                node!("input", {
                    "required": true,
                    "autoComplete": "given-name",
                    "maxLength": 64,
                    "value": cx.get("name"),
                    "onChange": cx.get("inputOnChange"),
                    "placeholder": "Your name"
                }, [])
            ])).into()),
            cx.when("whenRecovery", |cx| (node!("label", {}, [
                "Email",
                node!("input", {
                    "required": true,
                    "type": "email",
                    "autoComplete": "username",
                    "autoCapitalize": "none",
                    "maxLength": 254,
                    "value": cx.get("email"),
                    "onChange": cx.get("inputOnChange"),
                    "placeholder": "you@example.com"
                }, [])
            ])).into()),
            cx.when("whenReset", |cx| (node!("label", {}, [
                "Password",
                node!("span", {"className": "password"}, [
                    node!("input", {
                        "required": true,
                        "type": cx.get("inputType"),
                        "autoComplete": cx.get("inputAutoComplete"),
                        "minLength": cx.get("inputMinLength"),
                        "maxLength": 200,
                        "value": cx.get("pass"),
                        "onChange": cx.get("inputOnChange"),
                        "placeholder": cx.get("inputPlaceholder")
                    }, []),
                    node!("button", {"type": "button", "aria-label": cx.get("buttonAriaLabel"), "onClick": cx.get("buttonOnClick")}, [
                        cx.choice("ifVisible", |cx| (node!(cx.get("eyeOff"), {}, [])).into(), |cx| (node!(cx.get("eye"), {}, [])).into())
                    ])
                ])
            ])).into()),
            cx.when("whenModeLogin", |cx| (node!("button", {
                "type": "button",
                "className": "text-button forgot",
                "onClick": cx.get("textButtonForgotOnClick")
            }, ["Forgot password?"])).into()),
            cx.when("whenError", |cx| (node!("p", {"role": "alert", "className": "notice error"}, [cx.get("error")])).into()),
            node!("button", {"disabled": cx.get("busy"), "className": "primary full"}, [
                cx.choice("ifBusy", |cx| (node!(cx.get("loaderCircle"), {"className": "spin"}, [])).into(), |_cx| (false).into()),
                cx.get("primaryFullText"),
                cx.when("whenBusyRecovery", |cx| (node!(cx.get("check"), {}, [])).into())
            ])
        ]),
        cx.when("whenRecovery2", |cx| (node!("button", {"className": "text-button full", "disabled": cx.get("busy"), "onClick": cx.get("recovered")}, ["Cancel password change"])).into()),
        cx.when("whenRecovery3", |cx| (node!("div", {"className": "auth-links"}, [
            cx.choice("ifReset", |cx| (node!("button", {"onClick": cx.get("buttonOnClick")}, ["Back to log in"])).into(), |cx| (cx.choice("ifDevice", |cx| (node!("#fragment", {}, [
                node!("button", {"onClick": cx.get("buttonOnClick")}, [cx.get("buttonText")]),
                node!("button", {"onClick": cx.get("buttonOnClick2")}, ["Use a synced account"])
            ])).into(), |cx| (node!("#fragment", {}, [
                node!("button", {"onClick": cx.get("buttonOnClick")}, [cx.get("buttonText")]),
                node!("button", {"className": "muted-link", "onClick": cx.get("mutedLinkOnClick")}, [node!(cx.get("keyRound"), {}, []), "Use a device library"])
            ])).into())).into())
        ])).into())
    ])
}
