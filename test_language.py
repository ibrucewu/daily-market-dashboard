"""Language preference: follow system by default, manual zh/en overrides."""
import pathlib
import unittest

ROOT = pathlib.Path(__file__).parent
INDEX = (ROOT / "site/index.html").read_text(encoding="utf-8")
PREFS = (ROOT / "site/preferences.js").read_text(encoding="utf-8")
STANDALONE = {
    name: (ROOT / f"site/{name}").read_text(encoding="utf-8")
    for name in ("daily-brief.js", "feedback.js", "paywall.js")
}


class LanguagePreferenceTest(unittest.TestCase):
    def test_settings_has_three_options(self):
        self.assertIn(
            '<select id="language">'
            '<option value="auto">跟随系统</option>'
            '<option value="zh">简体中文</option>'
            '<option value="en">English</option></select>',
            INDEX,
        )

    def test_first_visit_and_auto_follow_browser(self):
        # absent/invalid saved value normalizes to auto
        self.assertIn(
            "languagePreference=['auto','zh','en'].includes(savedLanguage)"
            "?savedLanguage:'auto'",
            PREFS,
        )
        # auto resolves from the browser language, manual values win
        self.assertIn(
            "english=languagePreference==='auto'"
            "?!/^zh/i.test(navigator.language||'zh')"
            ":languagePreference==='en'",
            PREFS,
        )

    def test_manual_choice_is_saved_and_shown(self):
        self.assertIn("$('#language').value=languagePreference", PREFS)
        self.assertIn("language.value=languagePreference", PREFS)
        self.assertIn("save('atlas-language',nextLanguage)", PREFS)
        # switching preference without changing resolved language needs no reload
        self.assertIn("if(nextEnglish!==english){location.reload();return}", PREFS)

    def test_standalone_scripts_resolve_auto(self):
        for name, text in STANDALONE.items():
            with self.subTest(script=name):
                self.assertIn("if(v==='en')return true;if(v==='zh')return false", text)
                self.assertIn("!/^zh/i.test(navigator.language||'zh')", text)


if __name__ == "__main__":
    unittest.main()
