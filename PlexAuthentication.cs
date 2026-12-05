using System;
using System.Collections.Generic;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Kiota.Abstractions;
using Microsoft.Kiota.Abstractions.Authentication;
using Microsoft.Kiota.Http.HttpClientLibrary;

namespace OpenPlexApi;

public sealed class PlexAuthentication : IAuthenticationProvider
{
    private const string TokenHeader = "X-Plex-Token";
    private readonly Dictionary<string, string> tokens = new(StringComparer.OrdinalIgnoreCase);

    public PlexAuthentication(IEnumerable<KeyValuePair<Uri, string>> credentials)
    {
        foreach (var (uri, token) in credentials)
        {
            var origin = GetOrigin(uri);
            ArgumentException.ThrowIfNullOrWhiteSpace(token);
            tokens.Add(origin, token);
        }
    }

    public static HttpClientRequestAdapter CreateAdapter(Uri mediaServer, IEnumerable<KeyValuePair<Uri, string>> credentials)
    {
        var origin = GetOrigin(mediaServer);
        var authentication = new PlexAuthentication(credentials);
        var client = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false });
        return new ScopedAdapter(authentication, client) { BaseUrl = origin };
    }

    public Task AuthenticateRequestAsync(RequestInformation request,
        Dictionary<string, object>? additionalAuthenticationContext = null, CancellationToken cancellationToken = default)
    {
        request.Headers.Remove(TokenHeader);
        var uri = request.URI;
        if ((uri.Scheme is "http" or "https") && tokens.TryGetValue(uri.GetLeftPart(UriPartial.Authority), out var token))
            request.Headers.TryAdd(TokenHeader, token);
        return Task.CompletedTask;
    }

    private static string GetOrigin(Uri uri)
    {
        if (!uri.IsAbsoluteUri || uri.Scheme is not ("http" or "https") ||
            uri.AbsolutePath != "/" || uri.Query.Length != 0 || uri.Fragment.Length != 0 || uri.UserInfo.Length != 0)
            throw new ArgumentException("Expected an HTTP(S) origin without a path, query, fragment, or credentials.", nameof(uri));
        return uri.GetLeftPart(UriPartial.Authority);
    }

    private sealed class ScopedAdapter : HttpClientRequestAdapter
    {
        private readonly HttpClient client;

        public ScopedAdapter(PlexAuthentication authentication, HttpClient client)
            : base(authentication, httpClient: client) => this.client = client;

        protected override void Dispose(bool disposing)
        {
            if (disposing) client.Dispose();
            base.Dispose(disposing);
        }
    }
}
