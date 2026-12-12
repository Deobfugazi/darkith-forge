package com.darkith.transliaison.ime

/**
 * English Language Resource Pack — the offline lexical substrate (DK-SIC-001 §5.3).
 *
 * The bundled seed is deliberately small and inspectable: it is the *mechanism* proof, not a claim
 * of full English coverage. Valid-word membership, morphology and frequency are kept separate, as
 * §5.3 requires. A larger pinned dictionary is admitted later by replacing [SEED] and recording its
 * identity, version, licence and checksum — never by inventing a second code path.
 */
object Elrp {

    const val IDENTITY = "darkith-elrp-seed"
    const val VERSION = "1"

    /** Common English headwords plus the technical/darkith vocabulary the host actually types. */
    private val SEED: Set<String> by lazy { setOf(
        "the", "be", "to", "of", "and", "a", "in", "that", "have", "i", "it", "for", "not", "on",
        "with", "he", "as", "you", "do", "at", "this", "but", "his", "by", "from", "they", "we",
        "say", "her", "she", "or", "an", "will", "my", "one", "all", "would", "there", "their",
        "what", "so", "up", "out", "if", "about", "who", "get", "which", "go", "me", "when",
        "make", "can", "like", "time", "no", "just", "him", "know", "take", "people", "into",
        "year", "your", "good", "some", "could", "them", "see", "other", "than", "then", "now",
        "look", "only", "come", "its", "over", "think", "also", "back", "after", "use", "two",
        "how", "our", "work", "first", "well", "way", "even", "new", "want", "because", "any",
        "these", "give", "day", "most", "us", "is", "are", "was", "were", "been", "has", "had",
        "did", "does", "said", "made", "went", "got", "seen", "known", "taken", "given",
        "word", "words", "text", "type", "typing", "keyboard", "key", "keys", "press", "space",
        "darkith", "omega", "forge", "homekeeper", "android", "kotlin", "build", "termux",
        "phone", "device", "file", "files", "path", "data", "code", "run", "test", "gate",
        "clipboard", "copy", "paste", "cut", "history", "sync", "local", "offline", "native",
        "the", "and", "yes", "no", "ok", "okay", "thanks", "please", "hello", "sorry", "sure"
    ) + STARTER_V0 }

    /**
     * Frequency-ordered starter words from the DK-SIC-001 MVP bundle (assets/elrp/en_lexicon_freq.txt),
     * deduplicated against the seed above. UNPINNED: no licence/version/checksum is recorded, so G4
     * stays OPEN until a pinned pack replaces it. Frequency is never a validity oracle.
     */
    private val STARTER_V0: List<String> = listOf(
        "doing", "having", "am", "message", "today", "tomorrow", "yesterday", "morning", "night",
        "week", "month", "home", "house", "school", "friend", "family", "mother", "father",
        "brother", "sister", "name", "life", "world", "hand", "part", "child", "eye", "woman",
        "man", "place", "case", "point", "government", "company", "number", "group", "problem",
        "fact", "water", "money", "lot", "right", "study", "book", "job", "business", "issue",
        "side", "kind", "head", "service", "power", "hour", "game", "line", "end", "member", "law",
        "car", "city", "community", "team", "minute", "idea", "kid", "body", "information",
        "parent", "face", "others", "level", "office", "door", "health", "person", "art", "war",
        "party", "result", "change", "reason", "research", "girl", "guy", "moment", "air",
        "teacher", "force", "education", "love", "activity", "food", "country", "story", "example",
        "yourself", "development", "voice", "police", "mind", "evening", "color", "sunday",
        "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "thank", "maybe",
        "never", "always", "sometimes", "again", "still", "already", "together", "alone", "really",
        "very", "quite", "too", "much", "many", "more", "less", "least", "few", "little", "long",
        "short", "big", "small", "large", "great", "old", "young", "early", "late", "easy", "hard",
        "same", "different", "own", "last", "next", "open", "close", "start", "stop", "walk",
        "eat", "drink", "sleep", "read", "write", "listen", "speak", "talk", "tell", "ask",
        "answer", "help", "need", "hate", "believe", "feel", "watch", "hear", "find", "lose",
        "keep", "hold", "bring", "send", "call", "try", "fix", "break", "buy", "pay", "sell",
        "wait", "leave", "stay", "move", "turn", "follow", "lead", "learn", "teach", "remember",
        "forget", "understand", "explain", "decide", "choose", "hope", "wish", "plan", "dream",
        "live", "die", "smile", "laugh", "cry", "sing", "play", "fight", "win"
    )

    private val FREQ: Map<String, Int> by lazy {
        SEED.withIndex().associate { (i, w) -> w to (SEED.size - i) }
    }

    /** Suffix rules that expand the seed into valid inflections (§5.3 morphology, kept separate). */
    private val SUFFIXES = listOf("s", "es", "ed", "d", "ing", "er", "est", "ly", "s'", "'s")

    private val PREFIXES = listOf("un", "re", "in", "dis", "pre", "non")

    fun isValid(word: String): Boolean {
        val w = word.lowercase()
        if (w.isEmpty()) return false
        if (w in SEED) return true
        for (s in SUFFIXES) {
            if (w.endsWith(s) && w.length > s.length + 1 && w.dropLast(s.length) in SEED) return true
        }
        for (p in PREFIXES) {
            if (w.startsWith(p) && w.length > p.length + 1 && w.removePrefix(p) in SEED) return true
        }
        return false
    }

    fun frequency(word: String): Int = FREQ[word.lowercase()] ?: 0

    /** Rank 1 = most frequent; Int.MAX_VALUE = unknown. Derived from list order (UNPINNED, G4 OPEN). */
    fun rank(word: String): Int { val f = FREQ[word.lowercase()] ?: return Int.MAX_VALUE; return SEED.size - f + 1 }

    /** Pinned bigram seed BIGRAM-seed-v1: next-word baseline only. G6 stays OPEN until it beats a
     *  frequency-only baseline on a held-out corpus. */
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

    fun nextWords(previous: String?): List<String> =
        if (previous == null) emptyList() else BIGRAM_SEED[previous.lowercase()]?.take(4) ?: emptyList()

    /** Prefix lookup over the seed: the primary completion path (§5.4, one path only). */
    fun completing(prefix: String, limit: Int = 8): List<String> {
        val p = prefix.lowercase()
        if (p.isEmpty()) return emptyList()
        return SEED.asSequence()
            .filter { it.startsWith(p) && it != p }
            .sortedByDescending { frequency(it) }
            .take(limit)
            .toList()
    }

    /** Bounded edit-distance-1 candidates over the seed — the spelling-suggestion path. */
    fun near(word: String, limit: Int = 8): List<String> {
        val w = word.lowercase()
        if (w.isEmpty()) return emptyList()
        val out = ArrayList<Pair<String, Int>>()
        for (cand in SEED) {
            val d = editDistance(w, cand, 2)
            if (d in 1..2) out.add(cand to d)
        }
        return out.sortedWith(compareBy({ it.second }, { -frequency(it.first) }))
            .take(limit)
            .map { it.first }
    }

    private fun editDistance(a: String, b: String, cap: Int): Int {
        if (Math.abs(a.length - b.length) > cap) return cap + 1
        var prev = IntArray(b.length + 1) { it }
        var cur = IntArray(b.length + 1)
        for (i in 1..a.length) {
            cur[0] = i
            var rowMin = cur[0]
            for (j in 1..b.length) {
                val cost = if (a[i - 1] == b[j - 1]) 0 else 1
                cur[j] = minOf(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
                if (cur[j] < rowMin) rowMin = cur[j]
            }
            if (rowMin > cap) return cap + 1
            val t = prev; prev = cur; cur = t
        }
        return prev[b.length]
    }
}
