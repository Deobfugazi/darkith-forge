import android.text.InputType
import android.view.inputmethod.EditorInfo
import com.darkith.transliaison.ime.Elrp
import com.darkith.transliaison.ime.ImeLogic

var fails = 0
fun check(name: String, ok: Boolean, detail: String = "") { if (ok) println("PASS  $name") else { fails++; println("FAIL  $name  [$detail]") } }

fun main() {
    // --- lexicon (G4 stays OPEN: starter is unpinned; these only prove the mechanism) ---
    check("seed word is valid", Elrp.isValid("the"))
    check("bundle starter word is valid", Elrp.isValid("tomorrow") && Elrp.isValid("phone"))
    check("nonsense is invalid", !Elrp.isValid("xqzvw"))
    check("rank: frequent word ranks above rare word", Elrp.rank("the") < Elrp.rank("tomorrow"), "${Elrp.rank("the")} vs ${Elrp.rank("tomorrow")}")
    check("rank: unknown word is MAX", Elrp.rank("xqzvw") == Int.MAX_VALUE)
    check("next-word baseline: 'i' -> am", Elrp.nextWords("I").contains("am"))
    check("next-word baseline: null previous -> nothing", Elrp.nextWords(null).isEmpty())
    check("next-word baseline is bounded to 4", Elrp.nextWords("the").size == 4)

    // --- correction policy (G5 margin is a placeholder: the POLICY is what is tested) ---
    check("transposition teh -> the", ImeLogic.corrections("teh", emptySet()).contains("the"))
    check("autocorrect teh -> the", ImeLogic.autoCorrect("teh", emptySet()) == "the")
    check("autocorrect keeps leading capital", ImeLogic.autoCorrect("Teh", emptySet()) == "The")
    check("a valid word is never touched", ImeLogic.autoCorrect("the", emptySet()) == "the")
    check("no distance-1 candidate preserves the raw input", ImeLogic.autoCorrect("xqzvw", emptySet()) == "xqzvw")
    check("one-letter input is never corrected", ImeLogic.autoCorrect("q", emptySet()) == "q")
    check("a personal word is never 'corrected'", ImeLogic.autoCorrect("zorp", setOf("zorp")) == "zorp")
    check("a personal word is an admissible correction target", ImeLogic.autoCorrect("zork", setOf("zorl")) == "zorl")
    check("adjacent-key substitution (phpne -> phone)", ImeLogic.corrections("phpne", emptySet()).contains("phone"))
    check("word characters: letter and apostrophe only", ImeLogic.isWordChar('a') && ImeLogic.isWordChar('\'') && !ImeLogic.isWordChar(' ') && !ImeLogic.isWordChar('.'))

    // --- Enter (editor contract, §5.1) ---
    check("Enter: send action is performed", ImeLogic.enterAction(EditorInfo.IME_ACTION_SEND) == EditorInfo.IME_ACTION_SEND)
    check("Enter: NO_ENTER_ACTION wins over an action (multi-line field gets a newline)", ImeLogic.enterAction(EditorInfo.IME_ACTION_SEND or EditorInfo.IME_FLAG_NO_ENTER_ACTION) == -1)
    check("Enter: ACTION_NONE -> real Enter key", ImeLogic.enterAction(EditorInfo.IME_ACTION_NONE) == -1)
    check("Enter: ACTION_UNSPECIFIED -> real Enter key", ImeLogic.enterAction(EditorInfo.IME_ACTION_UNSPECIFIED) == -1)
    check("Enter: search action", ImeLogic.enterAction(EditorInfo.IME_ACTION_SEARCH) == EditorInfo.IME_ACTION_SEARCH)

    // --- privacy (G3) ---
    val text = InputType.TYPE_CLASS_TEXT
    check("plain text editor is not sensitive", !ImeLogic.isSensitiveEditor(text, 0))
    check("password is sensitive", ImeLogic.isSensitiveEditor(text or InputType.TYPE_TEXT_VARIATION_PASSWORD, 0))
    check("visible password is sensitive", ImeLogic.isSensitiveEditor(text or InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD, 0))
    check("web password is sensitive", ImeLogic.isSensitiveEditor(text or InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD, 0))
    check("numeric password is sensitive", ImeLogic.isSensitiveEditor(InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD, 0))
    check("NO_PERSONALIZED_LEARNING is sensitive", ImeLogic.isSensitiveEditor(text, EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING))
    check("plain number is not sensitive", !ImeLogic.isSensitiveEditor(InputType.TYPE_CLASS_NUMBER, 0))

    // --- clipboard admission (G8): sensitive is never stored ---
    check("ordinary clip is admitted", ImeLogic.clipAdmissible("meet at noon", false))
    check("platform-marked sensitive clip is dropped", !ImeLogic.clipAdmissible("meet at noon", true))
    check("6-digit code is dropped", !ImeLogic.clipAdmissible("123456", false))
    check("'password' text is dropped", !ImeLogic.clipAdmissible("my Password is x", false))
    check("blank clip is dropped", !ImeLogic.clipAdmissible("   ", false))

    println(if (fails == 0) "ime_logic_test: PASS" else "ime_logic_test: FAIL ($fails)")
    System.exit(if (fails == 0) 0 else 1)
}
