package android.database;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** A test stand-in: only what the provider fills in, and what the test reads back. */
public class MatrixCursor extends AbstractCursor {
    public final String[] columns;
    public final List<List<Object>> rows = new ArrayList<>();

    public MatrixCursor(String[] columns) {
        this.columns = columns;
    }

    public void addRow(Object[] values) {
        rows.add(Arrays.asList(values));
    }

    @Override
    public int getCount() {
        return rows.size();
    }

    @Override
    public String[] getColumnNames() {
        return columns;
    }

    @Override
    public String getString(int column) {
        return null;
    }

    @Override
    public short getShort(int column) {
        return 0;
    }

    @Override
    public int getInt(int column) {
        return 0;
    }

    @Override
    public long getLong(int column) {
        return 0;
    }

    @Override
    public float getFloat(int column) {
        return 0;
    }

    @Override
    public double getDouble(int column) {
        return 0;
    }

    @Override
    public boolean isNull(int column) {
        return true;
    }
}
