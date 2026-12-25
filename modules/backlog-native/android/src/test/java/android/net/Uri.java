package android.net;

import java.io.File;
import java.io.UnsupportedEncodingException;
import java.net.URLDecoder;
import java.util.ArrayList;
import java.util.List;

/** A test stand-in: path segments are split on "/" first and then decoded, as Android does. */
public class Uri {
    private final String text;

    private Uri(String text) {
        this.text = text;
    }

    public static Uri parse(String text) {
        return new Uri(text);
    }

    public static Uri fromParts(String scheme, String part, String fragment) {
        return new Uri(scheme + ":" + part + (fragment == null ? "" : "#" + fragment));
    }

    public static Uri fromFile(File file) {
        return new Uri("file://" + file.getPath());
    }

    public List<String> getPathSegments() {
        String rest = text.substring(text.indexOf("://") + 3);
        List<String> parts = new ArrayList<>();
        String[] split = rest.split("/");
        for (int i = 1; i < split.length; i++) {
            if (!split[i].isEmpty()) {
                try {
                    parts.add(URLDecoder.decode(split[i].replace("+", "%2B"), "UTF-8"));
                } catch (UnsupportedEncodingException error) {
                    throw new IllegalStateException(error);
                }
            }
        }
        return parts;
    }

    @Override
    public String toString() {
        return text;
    }

    public static final class Builder {
        private final StringBuilder path = new StringBuilder();
        private String scheme;
        private String authority;

        public Builder scheme(String value) {
            scheme = value;
            return this;
        }

        public Builder authority(String value) {
            authority = value;
            return this;
        }

        public Builder appendPath(String segment) {
            path.append('/').append(segment);
            return this;
        }

        public Uri build() {
            return new Uri(scheme + "://" + authority + path);
        }
    }
}
