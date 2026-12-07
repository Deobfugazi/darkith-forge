package darkith.keyboard

/**
 * Candidate generation + ranking + correction policy, three distinct stages
 * (DK-SIC-001 5.4, 5.5, 13). MVP generation: prefix completion, edit-distance-1
 * (deletion, transposition, adjacent-key substitution), personal vocabulary.
 * One primary path; benchmark before adding any second generator.
 */
class CandidateEngine(private val prefs: KeyboardPrefs, private val elrp: Elrp) {

    companion object {
        // QWERTY adjacency. Correction evidence identifier: ADJ-qwerty-v1.
        private val ADJACENCY: Map<Char, String> = mapOf(
            'q' to "wa", 'w' to "qesad", 'e' to "wsdrf", 'r' to "edfgt",
            't' to "rfghy", 'y' to "tghju", 'u' to "yhjkl", 'i' to "ujkol",
            'o' to "iklp", 'p' to "ol",
            'a' to "qwsz", 's' to "awedxz", 'd' to "sefcx", 'f' to "drgvc",
            'g' to "fthvb", 'h' to "gyjbn", 'j' to "hukmn", 'k' to "jilm",
            'l' to "ko",
            'z' to "asx", 'x' to "zsdc", 'c' to "xdfv", 'v' to "cfgb",
            'b' to "vghn", 'n' to "bhjm", 'm' to "njk"
        )

        // Pinned bigram seed table, BIGRAM-seed-v1. A handful of high-frequency
        // continuations for the next-word baseline only. G6 stays OPEN until the
        // predictor beats the frequency-only baseline on a held-out corpus.
        private val BIGRAM_SEED: Map<String, List<String>> = mapOf(
            "i" to listOf("am", "think", "know", "will", "can", "was", "have", "do", "just", "love"),
            "the" to listOf("same", "first", "other", "best", "most", "world", "way", "time", "day", "only"),
            "you" to listOf("are", "can", "will", "know", "want", "have", "should", "were", "do", "and"),
            "and" to listOf("the", "i", "we", "you", "it", "that", "then", "so", "all", "if"),
            "to" to listOf("be", "the", "do", "go", "get", "make", "see", "you", "me", "know"),
            "a" to listOf("lot", "few", "good", "new", "little", "long", "day", "man", "time", "way"),
            "is" to listOf("the", "a", "not", "that", "it", "still", "only", "what", "there", "how"),
            "it" to listOf("is", "was", "will", "does", "has", "would", "might", "can", "takes", "seems"),
            "we" to listOf("are", "will", "can", "have", "need", "should", "do", "know", "were", "all"),
            "that" to listOf("is", "was", "the", "you", "it", "we", "they", "this", "means", "would"),
            "this" to listOf("is", "was", "will", "means", "way", "time", "one", "should", "does", "has"),
            "my" to listOf("life", "phone", "work", "time", "way", "own", "mind", "heart", "name", "brother"),
            "no" to listOf("one", "way", "matter", "problem", "doubt", "idea", "need", "more", "time", "thank"),
            "dont" to listOf("know", "want", "care", "worry", "have", "think", "need", "like", "stop", "panic"),
            "what" to listOf("is", "was", "the", "do", "you", "if", "about", "are", "should", "happens"),
            "how" to listOf("to", "is", "do", "did", "can", "much", "long", "about", "does", "are"),
            "can" to listOf("you", "be", "do", "get", "we", "not", "help", "see", "make", "only"),
            "will" to listOf("be", "not", "do", "have", "get", "never", "take", "make", "come", "see"),
            "if" to listOf("you", "the", "it", "we", "they", "not", "so", "i", "there", "anything"),
            "but" to listOf("the", "i", "it", "we", "they", "not", "you", "that", "what", "still"),
            "there" to listOf("is", "are", "was", "were", "will", "must", "should", "seems", "remains", "exists"),
            "they" to listOf("are", "will", "can", "have", "said", "do", "were", "is", "know", "want"),
            "do" to listOf("you", "not", "it", "we", "i", "that", "they", "so", "this", "anything"),
            "not" to listOf("to", "the", "be", "a", "just", "only", "even", "for", "do", "one")
        )
    }

    /** Stage 1+2: generate and rank completions for the composing word. */
    fun suggest(composing: String): List<String> {
        val w = composing.lowercase()
        if (w.isEmpty()) return emptyList()
        val out = LinkedHashSet<String>()
        for (p in prefs.personalWords()) if (p.startsWith(w)) out.add(p)
        out.addAll(elrp.complete(w, 5))
        return out.take(6)
    }

    /** Stage 1+2: distance-1 corrections that exist in the lexicon. */
    fun corrections(word: String): List<String> {
        val w = word.lowercase()
        val found = LinkedHashSet<String>()
        // deletions
        for (i in w.indices) found.add(w.removeRange(i, i + 1))
        // transpositions
        for (i in 0 until w.length - 1) {
            val chars = w.toCharArray()
            val t = chars[i]; chars[i] = chars[i + 1]; chars[i + 1] = t
            found.add(String(chars))
        }
        // adjacent-key substitutions
        for (i in w.indices) {
            val neighbors = ADJACENCY[w[i]] ?: continue
            for (n in neighbors) {
                val chars = w.toCharArray()
                chars[i] = n
                found.add(String(chars))
            }
        }
        // personal vocabulary is always admissible
        for (p in prefs.personalWords()) if (p == w) found.add(p)
        return found.filter { elrp.isValid(it) || prefs.personalWords().contains(it) }
            .sortedWith(compareBy({ elrp.rank(it) }, { it }))
    }

    /**
     * Stage 3: correction policy. Auto-replace only when the word is invalid,
     * a distance-1 correction exists, and its frequency rank is within the
     * conservative margin. Margin 2000 is a placeholder pending calibration
     * on a declared corpus (G5). Otherwise preserve the raw input.
     */
    fun autoCorrect(raw: String): String {
        val w = raw.lowercase()
        if (elrp.isValid(w) || prefs.personalWords().contains(w)) return raw
        val top = corrections(w).firstOrNull() ?: return raw
        return if (elrp.rank(top) <= 2000) top else raw
    }

    /** Next-word baseline: bigram seed, else nothing. Frequency-only fallback is OPEN (G6). */
    fun nextWords(previousWord: String?): List<String> {
        if (previousWord == null) return emptyList()
        return BIGRAM_SEED[previousWord.lowercase()]?.take(4) ?: emptyList()
    }
}
