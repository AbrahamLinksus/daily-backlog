package android.media;

/** A test stand-in for the Android class, which only throws on a PC. */
public class AudioAttributes {
    public static final int USAGE_NOTIFICATION = 5;
    public static final int USAGE_ALARM = 4;
    public static final int CONTENT_TYPE_SONIFICATION = 4;

    public int usage;

    public int getUsage() {
        return usage;
    }

    public static class Builder {
        private final AudioAttributes built = new AudioAttributes();

        public Builder setUsage(int usage) {
            built.usage = usage;
            return this;
        }

        public Builder setContentType(int type) {
            return this;
        }

        public AudioAttributes build() {
            return built;
        }
    }
}
