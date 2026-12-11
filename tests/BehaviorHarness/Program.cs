using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using System.Net;
using OpenPlexApi.Client;

var requests = new List<HttpRequestMessage>();
using var pmsHttp = new HttpClient(new RecordingHandler(requests))
{
    BaseAddress = new Uri("https://pms.example.test"),
};
var accountRequests = new List<HttpRequestMessage>();
using var accountHttp = new HttpClient(new RecordingHandler(accountRequests))
{
    BaseAddress = new Uri("https://plex.tv/api/v2"),
};
using var account = new PlexClient(accountHttp, "account-secret", "behavior-test");
using var pms = new PlexClient(pmsHttp, "pms-secret", "behavior-test");
var identity = await pms.General.GetIdentityAsync();
var resources = await account.PlexTvV2Plex.GetServerResourcesAsync(new Option<int>(1), new Option<int>(1), new Option<int>(1));
if (identity.StatusCode != HttpStatusCode.OK || identity.Deserialize()?.MediaContainer?.VarVersion != "1.2.3" ||
    resources.StatusCode != HttpStatusCode.OK || resources.Deserialize()?.Count != 0)
    throw new InvalidOperationException("Identity or cloud resources fixture response did not decode.");

var pmsRequest = requests.Single();
if (pmsRequest.RequestUri?.AbsoluteUri != "https://pms.example.test/identity" ||
    pmsRequest.Headers.GetValues("X-Plex-Token").Single() != "pms-secret")
    throw new InvalidOperationException("PMS destination or token was not applied correctly.");

var accountRequest = accountRequests.Single();
if (accountRequest.RequestUri?.AbsoluteUri != "https://plex.tv/api/v2/resources?includeHttps=1&includeRelay=1&includeIPv6=1" ||
    accountRequest.Headers.GetValues("X-Plex-Token").Single() != "account-secret")
    throw new InvalidOperationException("Account destination or token was not applied correctly.");
if (requests.Any(request => request.Headers.Contains("X-Plex-Token") && request.Headers.GetValues("X-Plex-Token").Single() == "account-secret"))
    throw new InvalidOperationException("Account credentials leaked to the PMS client.");

Console.WriteLine("Behavior harness passed: local fixtures decoded on PMS and cloud clients with isolated destinations and credentials.");

sealed class RecordingHandler(List<HttpRequestMessage> requests) : HttpMessageHandler
{
    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        requests.Add(request);
        return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
        {
            RequestMessage = request,
            Content = new StringContent(request.RequestUri?.AbsolutePath == "/api/v2/resources"
                ? "[]"
                : "{\"MediaContainer\":{\"claimed\":true,\"machineIdentifier\":\"fixture\",\"size\":0,\"version\":\"1.2.3\"}}", System.Text.Encoding.UTF8, "application/json"),
        });
    }
}
