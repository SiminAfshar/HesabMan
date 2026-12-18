using System.Buffers.Binary;
using System.IO.Compression;
using System.Text;

namespace HesabeMan.Api.Features.Profile;

// The browser converts JPG/PNG/WebP to a small, non-interlaced 8-bit PNG.
// Verify structure, CRCs and bounded decoded scanlines; persist only pixel chunks.
public static class AvatarPng
{
    public const int MaxBytes = 512 * 1024;
    public const int MaxDimension = 320;

    public static bool TryPrepare(byte[] input, out byte[] output)
    {
        output = [];
        ReadOnlySpan<byte> signature = [137, 80, 78, 71, 13, 10, 26, 10];
        if (input.Length < 45 || input.Length > MaxBytes || !input.AsSpan(0, 8).SequenceEqual(signature)) return false;

        using var clean = new MemoryStream();
        using var compressed = new MemoryStream();
        clean.Write(signature);
        int offset = 8, width = 0, height = 0, channels = 0, chunks = 0;
        bool header = false, ended = false, dataStarted = false, dataEnded = false;

        while (offset + 12 <= input.Length)
        {
            if (++chunks > 4096) return false;
            var size = BinaryPrimitives.ReadUInt32BigEndian(input.AsSpan(offset, 4));
            if (size > (uint)(input.Length - offset - 12)) return false;
            int length = (int)size;
            var type = Encoding.ASCII.GetString(input, offset + 4, 4);
            var payload = input.AsSpan(offset + 8, length);
            var storedCrc = BinaryPrimitives.ReadUInt32BigEndian(input.AsSpan(offset + 8 + length, 4));
            if (Crc32(input.AsSpan(offset + 4, length + 4)) != storedCrc) return false;
            if (!header && type != "IHDR") return false;

            if (type == "IHDR")
            {
                if (header || length != 13) return false;
                uint w = BinaryPrimitives.ReadUInt32BigEndian(payload[..4]);
                uint h = BinaryPrimitives.ReadUInt32BigEndian(payload.Slice(4, 4));
                if (w is 0 or > MaxDimension || h is 0 or > MaxDimension) return false;
                if (payload[8] != 8 || (payload[9] != 2 && payload[9] != 6)
                    || payload[10] != 0 || payload[11] != 0 || payload[12] != 0) return false;
                width = (int)w;
                height = (int)h;
                channels = payload[9] == 6 ? 4 : 3;
                header = true;
            }
            else if (type == "IDAT")
            {
                if (dataEnded) return false;
                dataStarted = true;
                compressed.Write(payload);
            }
            else if (type == "IEND")
            {
                if (length != 0 || !dataStarted || compressed.Length == 0) return false;
                ended = true;
            }
            else
            {
                // Unknown critical chunks are unsupported; ancillary metadata is dropped.
                if ((input[offset + 4] & 32) == 0) return false;
                if (dataStarted) dataEnded = true;
            }

            if (type is "IHDR" or "IDAT" or "IEND")
                clean.Write(input.AsSpan(offset, length + 12));
            offset += length + 12;
            if (ended) break;
        }

        if (!ended || offset != input.Length) return false;
        try
        {
            compressed.Position = 0;
            using var inflater = new ZLibStream(compressed, CompressionMode.Decompress);
            var row = new byte[width * channels + 1];
            for (int y = 0; y < height; y++)
            {
                inflater.ReadExactly(row);
                if (row[0] > 4) return false;
            }
            if (inflater.ReadByte() != -1) return false;
        }
        catch (InvalidDataException) { return false; }
        catch (IOException) { return false; }

        output = clean.ToArray();
        return true;
    }

    private static uint Crc32(ReadOnlySpan<byte> data)
    {
        uint crc = uint.MaxValue;
        foreach (byte value in data)
        {
            crc ^= value;
            for (int bit = 0; bit < 8; bit++)
                crc = (crc & 1) != 0 ? (crc >> 1) ^ 0xedb88320u : crc >> 1;
        }
        return ~crc;
    }
}
