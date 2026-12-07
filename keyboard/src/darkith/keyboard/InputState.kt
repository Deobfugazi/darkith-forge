package darkith.keyboard

/**
 * Input-state revision owner. Every editor-state change bumps the revision;
 * any future asynchronous prediction result carries the revision it was
 * computed against and is discarded when stale (DK-SIC-001 5.1).
 */
class InputState {
    @Volatile var revision: Long = 0
        private set

    fun bump(): Long {
        revision += 1
        return revision
    }

    fun isCurrent(revision: Long): Boolean = revision == this.revision
}
