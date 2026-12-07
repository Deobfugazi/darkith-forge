package darkith.keyboard

import android.content.Context
import android.os.Handler
import android.os.Looper
import java.util.Locale

/**
 * English Language Resource Pack loader (DK-SIC-001 5.3).
 *
 * Format of assets/elrp/en_lexicon_freq.txt: one word per line, lowercased,
 * ordered by descending frequency (line order = rank). Comment lines start
 * with '#'. The bundled starter list is UNPINNED: G4 stays OPEN until a
 * licensed, checksummed, versioned pack (Hunspell/SCOWL lineage) replaces it.
 * Frequency is never used as a validity oracle.
 */
class Elrp(private val context: Context) {

    private val freq = HashMap<String, Int>()
    private val sorted = ArrayList<String>()

    @Volatile
    var isReady: Boolean = false
        private set

    fun loadAsync(onReady: (() -> Unit)? = null) {
        val main = Handler(Looper.getMainLooper())
        Thread {
            try {
                context.assets.open("elrp/en_lexicon_freq.txt").bufferedReader().useLines { lines ->
                    var rank = 0
                    for (raw in lines) {
                        val line = raw.trim().lowercase(Locale.US)
                        if (line.isEmpty() || line.startsWith("#")) continue
                        rank++
                        val word = line.split('\t')[0].trim()
                        if (word.isEmpty() || freq.containsKey(word)) continue
                        freq[word] = rank
                        sorted.add(word)
                    }
                }
                sorted.sort()
                isReady = true
            } catch (e: Exception) {
                isReady = false
            }
            onReady?.let { cb -> main.post { cb() } }
        }.start()
    }

    fun isValid(word: String): Boolean = isReady && freq.containsKey(word)

    fun rank(word: String): Int = freq[word] ?: Int.MAX_VALUE

    /** Prefix completions, frequency-ranked, bounded scan. */
    fun complete(prefix: String, limit: Int): List<String> {
        if (!isReady || prefix.isEmpty()) return emptyList()
        val idx = sorted.binarySearch(prefix)
        val start = if (idx >= 0) idx else -(idx + 1)
        val scan = ArrayList<String>(limit * 8)
        var i = start
        while (i < sorted.size && sorted[i].startsWith(prefix) && scan.size < limit * 20) {
            scan.add(sorted[i])
            i++
        }
        return scan.sortedBy { rank(it) }.take(limit)
    }
}
