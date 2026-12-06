namespace TCC.Contabilidade.Domain.Exceptions;

public abstract class DomainException : Exception
{
    public int StatusCode { get; }

    protected DomainException(string message, int statusCode) : base(message)
    {
        StatusCode = statusCode;
    }
}

public sealed class BadRequestException : DomainException
{
    public BadRequestException(string message) : base(message, 400) { }
}

public sealed class UnauthorizedDomainException : DomainException
{
    public UnauthorizedDomainException(string message) : base(message, 401) { }
}

public sealed class ForbiddenDomainException : DomainException
{
    public ForbiddenDomainException(string message = "Seu nível de acesso não permite esta operação.") : base(message, 403) { }
}

public sealed class NotFoundDomainException : DomainException
{
    public NotFoundDomainException(string message) : base(message, 404) { }
}

public sealed class ConflictDomainException : DomainException
{
    public ConflictDomainException(string message) : base(message, 409) { }
}
