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

var listingResponse = await pms.Content.ListContentAsync(1);
var streams = listingResponse.Deserialize()?.MediaContainer?.Metadata?.Single().Media?.Single().Part?.Single().Stream
    ?? throw new InvalidOperationException("Listing stream fixture did not decode.");
decimal?[] expectedScores = [95.5m, 9511m, 14719m, 5654m, 1743m, 22459m, 6957m, 54567m];
if (!streams.Select(stream => stream.Score).SequenceEqual(expectedScores))
    throw new InvalidOperationException("Numeric and quoted subtitle scores were not preserved.");

Console.WriteLine("Behavior harness passed: isolated PMS/cloud destinations and credentials, plus listing decoding with numeric and quoted subtitle scores.");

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
                : request.RequestUri?.AbsolutePath == "/library/sections/1/all"
                    ? """
                      {"MediaContainer":{"size":1,"Metadata":[{"ratingKey":"100","Media":[{"id":1,"Part":[{"id":2,"Stream":[{"id":3,"streamType":3,"score":95.5},{"id":4,"streamType":3,"score":"9511"},{"id":5,"streamType":3,"score":"14719"},{"id":6,"streamType":3,"score":"5654"},{"id":7,"streamType":3,"score":"1743"},{"id":8,"streamType":3,"score":"22459"},{"id":9,"streamType":3,"score":"6957"},{"id":10,"streamType":3,"score":"54567"}]}]}]}]}}
                      """
                    : "{\"MediaContainer\":{\"claimed\":true,\"machineIdentifier\":\"fixture\",\"size\":0,\"version\":\"1.2.3\"}}", System.Text.Encoding.UTF8, "application/json"),
        });
    }
}
