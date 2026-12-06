using System.Text.RegularExpressions;

namespace TCC.Contabilidade.Domain.ValueObjects;

public static class CnpjValidator
{
    public static string Normalize(string input)
    {
        return Regex.Replace(input, @"[.\-/\s]", "").ToUpperInvariant();
    }

    public static bool IsValid(string? input)
    {
        if (string.IsNullOrWhiteSpace(input)) return false;
        if (Regex.IsMatch(input, @"[^\da-z./\-\s]", RegexOptions.IgnoreCase)) return false;
        var cnpj = Normalize(input);
        if (!Regex.IsMatch(cnpj, @"^[A-Z0-9]{12}\d{2}$")) return false;
        if (Regex.IsMatch(cnpj, @"^(\d)\1{13}$")) return false;

        int CalcDigit(string val)
        {
            int sum = 0, weight = 2;
            for (int i = val.Length - 1; i >= 0; i--)
            {
                sum += (val[i] - '0') * weight;
                weight = weight == 9 ? 2 : weight + 1;
            }
            var rem = sum % 11;
            return rem < 2 ? 0 : 11 - rem;
        }

        var d1 = CalcDigit(cnpj[..12]);
        var d2 = CalcDigit(cnpj[..12] + d1);
        return cnpj.EndsWith($"{d1}{d2}");
    }
}
