#ifndef UNICODE
#define UNICODE
#endif
#ifndef _UNICODE
#define _UNICODE
#endif
#define WIN32_LEAN_AND_MEAN

#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <winhttp.h>
#include <dwmapi.h>
#include <objbase.h>
#include <shlwapi.h>
#include <wchar.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <string>
#include <vector>
#include <algorithm>

/* ============================================================================
 * Vybe Music — True Native 64-bit Offline-Capable Windows Desktop Application
 *
 * ZERO PowerShell. ZERO external local server. ZERO 127.0.0.1 connection errors.
 *
 * How it works:
 *  1. Maps virtual host "https://app.vybemusic.local/" directly to the local
 *     "...\Vybe Music\app\" folder via WebView2 SetVirtualHostNameToFolderMapping.
 *     Files load directly from disk inside WebView2 with zero TCP sockets,
 *     zero firewall prompts, and 100% offline support (even in Airplane Mode).
 *  2. Intercepts "https://app.vybemusic.local/api/*" in-process via WebView2
 *     WebResourceRequested + native Windows WinHTTP on background worker threads:
 *       - /api/health         -> instant offline-ready desktop health JSON
 *       - /api/saavn/*        -> native WinHTTP proxy with failover
 *       - /api/desktop/fetch  -> allowlisted native WinHTTP music catalog proxy
 *       - /api/audio/proxy    -> allowlisted native WinHTTP audio stream proxy
 *     When offline, API calls return clean offline JSON immediately while the
 *     desktop app plays local/offline tracks without any error page.
 *  3. Rare fallback (ONLY if WebView2 Runtime is missing on an older PC):
 *     Starts an in-process native C++ WinSock2 static file server bound to
 *     127.0.0.1:0 (OS-assigned guaranteed free port) before opening Edge/Chrome.
 * ============================================================================ */

#ifndef __EventToken_h__
#define __EventToken_h__
typedef struct EventRegistrationToken {
  __int64 value;
} EventRegistrationToken;
#endif

#ifndef _In_
#define _In_
#endif
#ifndef _In_opt_
#define _In_opt_
#endif
#ifndef _Out_
#define _Out_
#endif
#ifndef _Outptr_
#define _Outptr_
#endif
#ifndef _Outptr_result_maybenull_
#define _Outptr_result_maybenull_
#endif
#ifndef _Ret_maybenull_
#define _Ret_maybenull_
#endif
#ifndef __RPC__in
#define __RPC__in
#endif
#ifndef __RPC__in_opt
#define __RPC__in_opt
#endif
#ifndef __RPC__out
#define __RPC__out
#endif
#ifndef __RPC__deref_out_opt
#define __RPC__deref_out_opt
#endif

#include "WebView2.h"

#define VYBE_VIRTUAL_HOST L"app.vybemusic.local"
#define VYBE_START_URL L"https://app.vybemusic.local/index.html?desktop=1"
#define VYBE_API_FILTER L"https://app.vybemusic.local/api/*"
#define VYBE_WINDOW_CLASS L"VybeMusicMainWindowClass"
#define VYBE_WINDOW_TITLE L"Vybe Music"
#define VYBE_MUTEX_NAME L"Local\\VybeMusicDesktopSingleInstance"

#define WM_VYBE_WEBVIEW_FAILED (WM_APP + 101)
#define WM_VYBE_API_COMPLETE   (WM_APP + 102)

typedef HRESULT (STDAPICALLTYPE *PFN_CreateCoreWebView2EnvironmentWithOptions)(
    PCWSTR browserExecutableFolder,
    PCWSTR userDataFolder,
    ICoreWebView2EnvironmentOptions *environmentOptions,
    ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler *environmentCreatedHandler);

typedef BOOL (WINAPI *PFN_SetProcessDpiAwarenessContext)(HANDLE value);

static HWND g_hwnd = NULL;
static HMODULE g_webview2Dll = NULL;
static ICoreWebView2Environment *g_env = NULL;
static ICoreWebView2Controller *g_controller = NULL;
static ICoreWebView2 *g_webview = NULL;
static wchar_t g_installDir[MAX_PATH] = {0};
static wchar_t g_appDir[MAX_PATH] = {0};
static wchar_t g_userDataDir[MAX_PATH] = {0};
static bool g_shuttingDown = false;
static bool g_fallbackLaunched = false;

/* ============================================================================
 * String, URL, and File Helpers
 * ============================================================================ */

static bool file_exists_w(const wchar_t *path) {
  if (!path || !path[0]) return false;
  DWORD attrs = GetFileAttributesW(path);
  return (attrs != INVALID_FILE_ATTRIBUTES) && !(attrs & FILE_ATTRIBUTE_DIRECTORY);
}

static std::string wide_to_utf8(const std::wstring &w) {
  if (w.empty()) return std::string();
  int len = WideCharToMultiByte(CP_UTF8, 0, w.c_str(), (int)w.size(), NULL, 0, NULL, NULL);
  if (len <= 0) return std::string();
  std::string out((size_t)len, '\0');
  WideCharToMultiByte(CP_UTF8, 0, w.c_str(), (int)w.size(), &out[0], len, NULL, NULL);
  return out;
}

static std::wstring utf8_to_wide(const std::string &s) {
  if (s.empty()) return std::wstring();
  int len = MultiByteToWideChar(CP_UTF8, 0, s.c_str(), (int)s.size(), NULL, 0);
  if (len <= 0) return std::wstring();
  std::wstring out((size_t)len, L'\0');
  MultiByteToWideChar(CP_UTF8, 0, s.c_str(), (int)s.size(), &out[0], len);
  return out;
}

static std::string to_lower_ascii(std::string s) {
  for (size_t i = 0; i < s.size(); i++) {
    if (s[i] >= 'A' && s[i] <= 'Z') s[i] = (char)(s[i] - 'A' + 'a');
  }
  return s;
}

static int hex_val(char c) {
  if (c >= '0' && c <= '9') return c - '0';
  if (c >= 'a' && c <= 'f') return 10 + (c - 'a');
  if (c >= 'A' && c <= 'F') return 10 + (c - 'A');
  return -1;
}

static std::string url_decode(const std::string &in) {
  std::string out;
  out.reserve(in.size());
  for (size_t i = 0; i < in.size(); i++) {
    if (in[i] == '%' && i + 2 < in.size()) {
      int hi = hex_val(in[i + 1]);
      int lo = hex_val(in[i + 2]);
      if (hi >= 0 && lo >= 0) {
        out.push_back((char)((hi << 4) | lo));
        i += 2;
        continue;
      }
    } else if (in[i] == '+') {
      out.push_back(' ');
      continue;
    }
    out.push_back(in[i]);
  }
  return out;
}

static std::string get_query_param(const std::string &query, const std::string &key) {
  size_t pos = 0;
  while (pos < query.size()) {
    size_t amp = query.find('&', pos);
    if (amp == std::string::npos) amp = query.size();
    std::string pair = query.substr(pos, amp - pos);
    size_t eq = pair.find('=');
    if (eq != std::string::npos) {
      std::string k = pair.substr(0, eq);
      if (k == key) {
        return url_decode(pair.substr(eq + 1));
      }
    }
    pos = amp + 1;
  }
  return std::string();
}

static bool host_ends_with(const std::string &host, const char *suffix) {
  size_t slen = strlen(suffix);
  if (host.size() < slen) return false;
  return host.compare(host.size() - slen, slen, suffix) == 0;
}

static bool is_allowed_catalog_host(const std::string &hostLower) {
  return hostLower == "rss.marketingtools.apple.com" ||
         hostLower == "itunes.apple.com" ||
         hostLower == "saavn.sumit.co" ||
         hostLower == "jiosaavn-api-privatecvc2.vercel.app" ||
         hostLower == "api.audius.co" ||
         hostLower == "api-v2.soundcloud.com" ||
         hostLower == "soundcloud.com";
}

static bool is_allowed_audio_host(const std::string &hostLower) {
  return hostLower == "aac.saavncdn.com" ||
         host_ends_with(hostLower, ".saavncdn.com") ||
         hostLower == "api.audius.co" ||
         host_ends_with(hostLower, ".audius.co") ||
         hostLower == "audio-ssl.itunes.apple.com" ||
         host_ends_with(hostLower, ".mzstatic.com") ||
         host_ends_with(hostLower, ".sndcdn.com") ||
         hostLower == "media.soundcloud.com";
}

static void resolve_install_paths() {
  wchar_t selfPath[MAX_PATH] = {0};
  GetModuleFileNameW(NULL, selfPath, MAX_PATH);
  wchar_t *lastSlash = wcsrchr(selfPath, L'\\');
  if (lastSlash) *lastSlash = L'\0';
  wcsncpy(g_installDir, selfPath, MAX_PATH - 1);
  g_installDir[MAX_PATH - 1] = L'\0';

  _snwprintf(g_appDir, MAX_PATH - 1, L"%ls\\app", g_installDir);
  _snwprintf(g_userDataDir, MAX_PATH - 1, L"%ls\\UserData", g_installDir);
  CreateDirectoryW(g_userDataDir, NULL);
}

/* ============================================================================
 * Native Windows WinHTTP Client (Runs on Worker Thread, Zero PowerShell)
 * ============================================================================ */

struct HttpResult {
  bool ok;
  int statusCode;
  std::string contentType;
  std::string contentRange;
  std::string acceptRanges;
  std::vector<unsigned char> body;

  HttpResult() : ok(false), statusCode(503), contentType("application/json; charset=utf-8") {}
};

static std::wstring query_winhttp_header_w(HINTERNET hReq, DWORD flag) {
  DWORD size = 0;
  WinHttpQueryHeaders(hReq, flag, WINHTTP_HEADER_NAME_BY_INDEX, NULL, &size, WINHTTP_NO_HEADER_INDEX);
  if (GetLastError() != ERROR_INSUFFICIENT_BUFFER || size == 0) return std::wstring();
  std::wstring buf(size / sizeof(wchar_t), L'\0');
  if (!WinHttpQueryHeaders(hReq, flag, WINHTTP_HEADER_NAME_BY_INDEX, &buf[0], &size, WINHTTP_NO_HEADER_INDEX)) {
    return std::wstring();
  }
  while (!buf.empty() && buf.back() == L'\0') buf.pop_back();
  return buf;
}

static HttpResult winhttp_get(
    const std::string &urlUtf8,
    const std::wstring &rangeHeader,
    size_t maxBytes,
    int timeoutMs) {
  HttpResult res;
  std::wstring urlW = utf8_to_wide(urlUtf8);
  if (urlW.empty()) return res;

  URL_COMPONENTS uc;
  ZeroMemory(&uc, sizeof(uc));
  uc.dwStructSize = sizeof(uc);
  wchar_t hostBuf[256] = {0};
  wchar_t pathBuf[2048] = {0};
  wchar_t extraBuf[2048] = {0};
  uc.lpszHostName = hostBuf;
  uc.dwHostNameLength = 255;
  uc.lpszUrlPath = pathBuf;
  uc.dwUrlPathLength = 2047;
  uc.lpszExtraInfo = extraBuf;
  uc.dwExtraInfoLength = 2047;

  if (!WinHttpCrackUrl(urlW.c_str(), (DWORD)urlW.size(), 0, &uc)) {
    return res;
  }

  std::wstring fullPath = std::wstring(pathBuf) + std::wstring(extraBuf);
  if (fullPath.empty()) fullPath = L"/";

  HINTERNET hSession = WinHttpOpen(
      L"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
      WINHTTP_NO_PROXY_NAME,
      WINHTTP_NO_PROXY_BYPASS,
      0);
  if (!hSession) {
    hSession = WinHttpOpen(
        L"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
        WINHTTP_NO_PROXY_NAME,
        WINHTTP_NO_PROXY_BYPASS,
        0);
  }
  if (!hSession) return res;

  WinHttpSetTimeouts(hSession, timeoutMs, timeoutMs, timeoutMs, timeoutMs);

  HINTERNET hConnect = WinHttpConnect(hSession, hostBuf, uc.nPort, 0);
  if (!hConnect) {
    WinHttpCloseHandle(hSession);
    return res;
  }

  DWORD reqFlags = (uc.nScheme == INTERNET_SCHEME_HTTPS) ? WINHTTP_FLAG_SECURE : 0;
  HINTERNET hRequest = WinHttpOpenRequest(
      hConnect,
      L"GET",
      fullPath.c_str(),
      NULL,
      WINHTTP_NO_REFERER,
      WINHTTP_DEFAULT_ACCEPT_TYPES,
      reqFlags);

  if (!hRequest) {
    WinHttpCloseHandle(hConnect);
    WinHttpCloseHandle(hSession);
    return res;
  }

  DWORD redirectPolicy = WINHTTP_OPTION_REDIRECT_POLICY_ALWAYS;
  WinHttpSetOption(hRequest, WINHTTP_OPTION_REDIRECT_POLICY, &redirectPolicy, sizeof(redirectPolicy));
  DWORD decompressFlags = 3; /* WINHTTP_DECOMPRESSION_FLAG_ALL (gzip | deflate) */
  WinHttpSetOption(hRequest, 118 /* WINHTTP_OPTION_DECOMPRESSION */, &decompressFlags, sizeof(decompressFlags));

  std::wstring reqHeaders = L"Accept: application/json, */*\r\nAccept-Encoding: identity\r\n";
  if (!rangeHeader.empty()) {
    reqHeaders += L"Range: " + rangeHeader + L"\r\n";
  }

  if (WinHttpSendRequest(
          hRequest,
          reqHeaders.c_str(),
          (DWORD)reqHeaders.size(),
          WINHTTP_NO_REQUEST_DATA,
          0,
          0,
          0) &&
      WinHttpReceiveResponse(hRequest, NULL)) {
    DWORD statusCode = 0;
    DWORD statusSize = sizeof(statusCode);
    WinHttpQueryHeaders(
        hRequest,
        WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
        WINHTTP_HEADER_NAME_BY_INDEX,
        &statusCode,
        &statusSize,
        WINHTTP_NO_HEADER_INDEX);

    res.statusCode = (int)statusCode;
    std::wstring ct = query_winhttp_header_w(hRequest, WINHTTP_QUERY_CONTENT_TYPE);
    if (!ct.empty()) res.contentType = wide_to_utf8(ct);
    std::wstring cr = query_winhttp_header_w(hRequest, WINHTTP_QUERY_CONTENT_RANGE);
    if (!cr.empty()) res.contentRange = wide_to_utf8(cr);
    std::wstring ar = query_winhttp_header_w(hRequest, WINHTTP_QUERY_ACCEPT_RANGES);
    if (!ar.empty()) res.acceptRanges = wide_to_utf8(ar);

    res.body.reserve(16384);
    for (;;) {
      DWORD avail = 0;
      if (!WinHttpQueryDataAvailable(hRequest, &avail) || avail == 0) break;
      if (res.body.size() >= maxBytes) break;
      DWORD toRead = avail;
      if (res.body.size() + toRead > maxBytes) {
        toRead = (DWORD)(maxBytes - res.body.size());
      }
      size_t oldSize = res.body.size();
      res.body.resize(oldSize + toRead);
      DWORD readNow = 0;
      if (!WinHttpReadData(hRequest, &res.body[oldSize], toRead, &readNow) || readNow == 0) {
        res.body.resize(oldSize);
        break;
      }
      res.body.resize(oldSize + readNow);
    }
    res.ok = true;
  }

  WinHttpCloseHandle(hRequest);
  WinHttpCloseHandle(hConnect);
  WinHttpCloseHandle(hSession);
  return res;
}

static bool extract_https_host(const std::string &urlUtf8, std::string &outHostLower) {
  if (urlUtf8.compare(0, 8, "https://") != 0) return false;
  size_t hostStart = 8;
  size_t hostEnd = urlUtf8.find_first_of(":/?#", hostStart);
  if (hostEnd == std::string::npos) hostEnd = urlUtf8.size();
  if (hostEnd <= hostStart) return false;
  outHostLower = to_lower_ascii(urlUtf8.substr(hostStart, hostEnd - hostStart));
  return true;
}

static HttpResult make_json_result(int statusCode, const char *jsonBody) {
  HttpResult r;
  r.ok = true;
  r.statusCode = statusCode;
  r.contentType = "application/json; charset=utf-8";
  size_t len = strlen(jsonBody);
  r.body.assign((const unsigned char *)jsonBody, (const unsigned char *)jsonBody + len);
  return r;
}

/* ============================================================================
 * WebView2 In-Process API Request Routing
 * ============================================================================ */

struct ApiRequestContext {
  ICoreWebView2WebResourceRequestedEventArgs *args;
  ICoreWebView2Deferral *deferral;
  std::string uri;
  std::wstring rangeHeader;
  HttpResult result;

  ApiRequestContext() : args(NULL), deferral(NULL) {}
};

static HttpResult process_api_request(const std::string &uri, const std::wstring &rangeHeader) {
  const std::string prefix = "https://app.vybemusic.local";
  if (uri.compare(0, prefix.size(), prefix) != 0) {
    return make_json_result(404, "{\"error\":\"unknown_origin\"}");
  }

  std::string pathAndQuery = uri.substr(prefix.size());
  std::string path = pathAndQuery;
  std::string query;
  size_t qPos = pathAndQuery.find('?');
  if (qPos != std::string::npos) {
    path = pathAndQuery.substr(0, qPos);
    query = pathAndQuery.substr(qPos + 1);
  }

  if (path == "/api/health") {
    return make_json_result(200, "{\"status\":\"ok\",\"mode\":\"desktop-native\",\"offlineCapable\":true}");
  }

  if (path.compare(0, 11, "/api/saavn/") == 0) {
    std::string subPathAndQuery = pathAndQuery.substr(10); /* starts with "/" */
    HttpResult primary = winhttp_get("https://jiosaavn-api-privatecvc2.vercel.app" + subPathAndQuery, L"", 8 * 1024 * 1024, 10000);
    if (primary.ok && primary.statusCode >= 200 && primary.statusCode < 300 && !primary.body.empty()) {
      return primary;
    }
    HttpResult fallback = winhttp_get("https://saavn.sumit.co/api" + subPathAndQuery, L"", 8 * 1024 * 1024, 10000);
    if (fallback.ok && fallback.statusCode >= 200 && fallback.statusCode < 300 && !fallback.body.empty()) {
      return fallback;
    }
    return make_json_result(200, "{\"success\":false,\"offline\":true,\"data\":{\"results\":[]}}");
  }

  if (path == "/api/soundcloud/search") {
    return make_json_result(200, "{\"results\":[],\"total\":0}");
  }

  if (path == "/api/desktop/fetch") {
    std::string targetUrl = get_query_param(query, "url");
    std::string hostLower;
    if (!extract_https_host(targetUrl, hostLower) || !is_allowed_catalog_host(hostLower)) {
      return make_json_result(403, "{\"error\":\"host_not_allowed\"}");
    }
    HttpResult upstream = winhttp_get(targetUrl, L"", 8 * 1024 * 1024, 9000);
    if (!upstream.ok) {
      return make_json_result(503, "{\"offline\":true}");
    }
    return upstream;
  }

  if (path == "/api/audio/proxy") {
    std::string targetUrl = get_query_param(query, "url");
    std::string hostLower;
    if (!extract_https_host(targetUrl, hostLower) || !is_allowed_audio_host(hostLower)) {
      return make_json_result(403, "{\"error\":\"audio_host_not_allowed\"}");
    }
    HttpResult upstream = winhttp_get(targetUrl, rangeHeader, 36 * 1024 * 1024, 15000);
    if (!upstream.ok) {
      return make_json_result(503, "{\"offline\":true}");
    }
    if (upstream.contentType.empty()) upstream.contentType = "audio/mp4";
    if (upstream.acceptRanges.empty()) upstream.acceptRanges = "bytes";
    return upstream;
  }

  return make_json_result(200, "{\"offline\":true,\"results\":[]}");
}

static DWORD WINAPI api_worker_thread(LPVOID param) {
  ApiRequestContext *ctx = (ApiRequestContext *)param;
  if (!ctx) return 0;

  ctx->result = process_api_request(ctx->uri, ctx->rangeHeader);

  if (g_hwnd && !g_shuttingDown) {
    if (!PostMessageW(g_hwnd, WM_VYBE_API_COMPLETE, 0, (LPARAM)ctx)) {
      if (ctx->deferral) ctx->deferral->Release();
      if (ctx->args) ctx->args->Release();
      delete ctx;
    }
  } else {
    if (ctx->deferral) ctx->deferral->Release();
    if (ctx->args) ctx->args->Release();
    delete ctx;
  }
  return 0;
}

static const wchar_t *reason_phrase_for_status(int status) {
  switch (status) {
    case 200: return L"OK";
    case 206: return L"Partial Content";
    case 400: return L"Bad Request";
    case 403: return L"Forbidden";
    case 404: return L"Not Found";
    case 503: return L"Service Unavailable";
    default: return L"OK";
  }
}

static void complete_api_request_on_ui_thread(ApiRequestContext *ctx) {
  if (!ctx) return;

  if (g_env && ctx->args && !g_shuttingDown) {
    size_t bodySize = ctx->result.body.size();
    /* SHCreateMemStream creates an exact-length COM IStream with ZERO heap padding bytes */
    IStream *stream = SHCreateMemStream(
        bodySize > 0 ? ctx->result.body.data() : NULL,
        (UINT)bodySize);

    std::string headersUtf8 =
        "Content-Type: " + (ctx->result.contentType.empty() ? std::string("application/octet-stream") : ctx->result.contentType) + "\r\n" +
        "Access-Control-Allow-Origin: *\r\n" +
        "Cache-Control: no-store\r\n";
    if (!ctx->result.contentRange.empty()) {
      headersUtf8 += "Content-Range: " + ctx->result.contentRange + "\r\n";
    }
    if (!ctx->result.acceptRanges.empty()) {
      headersUtf8 += "Accept-Ranges: " + ctx->result.acceptRanges + "\r\n";
    }

    std::wstring headersW = utf8_to_wide(headersUtf8);
    ICoreWebView2WebResourceResponse *response = NULL;
    int status = (ctx->result.statusCode > 0) ? ctx->result.statusCode : 503;
    if (SUCCEEDED(g_env->CreateWebResourceResponse(
            stream,
            status,
            reason_phrase_for_status(status),
            headersW.c_str(),
            &response)) &&
        response) {
      ctx->args->put_Response(response);
      response->Release();
    }
    if (stream) stream->Release();
  }

  if (ctx->deferral) {
    ctx->deferral->Complete();
    ctx->deferral->Release();
  }
  if (ctx->args) {
    ctx->args->Release();
  }
  delete ctx;
}

/* ============================================================================
 * WebView2 COM Event & Completion Handlers
 * ============================================================================ */

class VybeWebResourceRequestedHandler : public ICoreWebView2WebResourceRequestedEventHandler {
  LONG m_refCount;

 public:
  VybeWebResourceRequestedHandler() : m_refCount(1) {}
  virtual ~VybeWebResourceRequestedHandler() {}

  HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void **ppvObject) override {
    if (!ppvObject) return E_POINTER;
    if (riid == IID_IUnknown || riid == IID_ICoreWebView2WebResourceRequestedEventHandler) {
      *ppvObject = static_cast<ICoreWebView2WebResourceRequestedEventHandler *>(this);
      AddRef();
      return S_OK;
    }
    *ppvObject = NULL;
    return E_NOINTERFACE;
  }

  ULONG STDMETHODCALLTYPE AddRef() override { return (ULONG)InterlockedIncrement(&m_refCount); }

  ULONG STDMETHODCALLTYPE Release() override {
    ULONG count = (ULONG)InterlockedDecrement(&m_refCount);
    if (count == 0) delete this;
    return count;
  }

  HRESULT STDMETHODCALLTYPE Invoke(
      ICoreWebView2 *sender,
      ICoreWebView2WebResourceRequestedEventArgs *args) override {
    (void)sender;
    if (!args) return S_OK;

    ICoreWebView2WebResourceRequest *req = NULL;
    if (FAILED(args->get_Request(&req)) || !req) return S_OK;

    LPWSTR uriW = NULL;
    req->get_Uri(&uriW);
    std::string uriUtf8 = uriW ? wide_to_utf8(uriW) : std::string();
    if (uriW) CoTaskMemFree(uriW);

    std::wstring rangeHeader;
    ICoreWebView2HttpRequestHeaders *headers = NULL;
    if (SUCCEEDED(req->get_Headers(&headers)) && headers) {
      LPWSTR rangeW = NULL;
      if (SUCCEEDED(headers->GetHeader(L"Range", &rangeW)) && rangeW) {
        rangeHeader = rangeW;
        CoTaskMemFree(rangeW);
      }
      headers->Release();
    }
    req->Release();

    ICoreWebView2Deferral *deferral = NULL;
    if (FAILED(args->GetDeferral(&deferral)) || !deferral) return S_OK;

    ApiRequestContext *ctx = new ApiRequestContext();
    ctx->args = args;
    ctx->args->AddRef();
    ctx->deferral = deferral;
    ctx->uri = uriUtf8;
    ctx->rangeHeader = rangeHeader;

    HANDLE hThread = CreateThread(NULL, 0, api_worker_thread, ctx, 0, NULL);
    if (hThread) {
      CloseHandle(hThread);
    } else {
      ctx->result = make_json_result(503, "{\"offline\":true}");
      complete_api_request_on_ui_thread(ctx);
    }
    return S_OK;
  }
};

static void resize_webview_to_window() {
  if (!g_controller || !g_hwnd) return;
  RECT bounds;
  GetClientRect(g_hwnd, &bounds);
  g_controller->put_Bounds(bounds);
}

class ControllerCompletedHandler : public ICoreWebView2CreateCoreWebView2ControllerCompletedHandler {
  LONG m_refCount;

 public:
  ControllerCompletedHandler() : m_refCount(1) {}
  virtual ~ControllerCompletedHandler() {}

  HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void **ppvObject) override {
    if (!ppvObject) return E_POINTER;
    if (riid == IID_IUnknown || riid == IID_ICoreWebView2CreateCoreWebView2ControllerCompletedHandler) {
      *ppvObject = static_cast<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler *>(this);
      AddRef();
      return S_OK;
    }
    *ppvObject = NULL;
    return E_NOINTERFACE;
  }

  ULONG STDMETHODCALLTYPE AddRef() override { return (ULONG)InterlockedIncrement(&m_refCount); }

  ULONG STDMETHODCALLTYPE Release() override {
    ULONG count = (ULONG)InterlockedDecrement(&m_refCount);
    if (count == 0) delete this;
    return count;
  }

  HRESULT STDMETHODCALLTYPE Invoke(HRESULT result, ICoreWebView2Controller *controller) override {
    if (FAILED(result) || !controller) {
      if (g_hwnd) PostMessageW(g_hwnd, WM_VYBE_WEBVIEW_FAILED, 0, 0);
      return S_OK;
    }

    g_controller = controller;
    g_controller->AddRef();

    if (SUCCEEDED(g_controller->get_CoreWebView2(&g_webview)) && g_webview) {
      ICoreWebView2Settings *settings = NULL;
      if (SUCCEEDED(g_webview->get_Settings(&settings)) && settings) {
        settings->put_IsStatusBarEnabled(FALSE);
        settings->put_AreDefaultContextMenusEnabled(FALSE);
        settings->put_AreDevToolsEnabled(FALSE);
        settings->put_IsZoomControlEnabled(FALSE);
        settings->put_IsBuiltInErrorPageEnabled(TRUE);
        settings->Release();
      }

      /* Map https://app.vybemusic.local/ directly to ...\Vybe Music\app\ on local disk.
       * Zero TCP ports, zero 127.0.0.1, zero firewall prompts, 100% offline capable! */
      ICoreWebView2_3 *webview3 = NULL;
      if (SUCCEEDED(g_webview->QueryInterface(IID_ICoreWebView2_3, (void **)&webview3)) && webview3) {
        webview3->SetVirtualHostNameToFolderMapping(
            VYBE_VIRTUAL_HOST,
            g_appDir,
            COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_ALLOW);
        webview3->Release();
      } else {
        if (g_hwnd) PostMessageW(g_hwnd, WM_VYBE_WEBVIEW_FAILED, 0, 0);
        return S_OK;
      }

      /* Intercept /api/* requests in-process via native WinHTTP */
      g_webview->AddWebResourceRequestedFilter(VYBE_API_FILTER, COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);
      VybeWebResourceRequestedHandler *apiHandler = new VybeWebResourceRequestedHandler();
      EventRegistrationToken token;
      g_webview->add_WebResourceRequested(apiHandler, &token);
      apiHandler->Release();

      resize_webview_to_window();
      g_controller->put_IsVisible(TRUE);
      g_webview->Navigate(VYBE_START_URL);
    }

    return S_OK;
  }
};

class EnvironmentCompletedHandler : public ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler {
  LONG m_refCount;

 public:
  EnvironmentCompletedHandler() : m_refCount(1) {}
  virtual ~EnvironmentCompletedHandler() {}

  HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void **ppvObject) override {
    if (!ppvObject) return E_POINTER;
    if (riid == IID_IUnknown || riid == IID_ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler) {
      *ppvObject = static_cast<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler *>(this);
      AddRef();
      return S_OK;
    }
    *ppvObject = NULL;
    return E_NOINTERFACE;
  }

  ULONG STDMETHODCALLTYPE AddRef() override { return (ULONG)InterlockedIncrement(&m_refCount); }

  ULONG STDMETHODCALLTYPE Release() override {
    ULONG count = (ULONG)InterlockedDecrement(&m_refCount);
    if (count == 0) delete this;
    return count;
  }

  HRESULT STDMETHODCALLTYPE Invoke(HRESULT result, ICoreWebView2Environment *env) override {
    if (FAILED(result) || !env || !g_hwnd) {
      if (g_hwnd) PostMessageW(g_hwnd, WM_VYBE_WEBVIEW_FAILED, 0, 0);
      return S_OK;
    }

    g_env = env;
    g_env->AddRef();

    ControllerCompletedHandler *handler = new ControllerCompletedHandler();
    HRESULT hr = g_env->CreateCoreWebView2Controller(g_hwnd, handler);
    handler->Release();
    if (FAILED(hr)) {
      PostMessageW(g_hwnd, WM_VYBE_WEBVIEW_FAILED, 0, 0);
    }
    return S_OK;
  }
};

static bool init_embedded_webview2() {
  wchar_t loaderPath[MAX_PATH] = {0};
  _snwprintf(loaderPath, MAX_PATH - 1, L"%ls\\WebView2Loader.dll", g_installDir);
  if (!file_exists_w(loaderPath)) return false;

  g_webview2Dll = LoadLibraryW(loaderPath);
  if (!g_webview2Dll) return false;

  PFN_CreateCoreWebView2EnvironmentWithOptions createEnv =
      reinterpret_cast<PFN_CreateCoreWebView2EnvironmentWithOptions>(
          reinterpret_cast<void *>(GetProcAddress(
              g_webview2Dll, "CreateCoreWebView2EnvironmentWithOptions")));
  if (!createEnv) return false;

  EnvironmentCompletedHandler *handler = new EnvironmentCompletedHandler();
  HRESULT hr = createEnv(NULL, g_userDataDir, NULL, handler);
  handler->Release();
  return SUCCEEDED(hr);
}

/* ============================================================================
 * Rare Fallback (ONLY if WebView2 Runtime is missing on an older PC):
 * Native In-Process C++ WinSock2 Server on OS-assigned Free Port (NO PowerShell!)
 * ============================================================================ */

static const char *mime_type_for_path(const std::string &path) {
  size_t dot = path.rfind('.');
  if (dot == std::string::npos) return "application/octet-stream";
  std::string ext = to_lower_ascii(path.substr(dot));
  if (ext == ".html") return "text/html; charset=utf-8";
  if (ext == ".js" || ext == ".mjs") return "application/javascript; charset=utf-8";
  if (ext == ".css") return "text/css; charset=utf-8";
  if (ext == ".json" || ext == ".webmanifest") return "application/json; charset=utf-8";
  if (ext == ".svg") return "image/svg+xml";
  if (ext == ".png") return "image/png";
  if (ext == ".jpg" || ext == ".jpeg") return "image/jpeg";
  if (ext == ".webp") return "image/webp";
  if (ext == ".ico") return "image/x-icon";
  if (ext == ".woff2") return "font/woff2";
  if (ext == ".woff") return "font/woff";
  return "application/octet-stream";
}

static void send_all(SOCKET s, const char *data, size_t len) {
  size_t sent = 0;
  while (sent < len) {
    int n = send(s, data + sent, (int)(len - sent), 0);
    if (n <= 0) break;
    sent += (size_t)n;
  }
}

static DWORD WINAPI fallback_client_thread(LPVOID param) {
  SOCKET client = (SOCKET)(UINT_PTR)param;
  char reqBuf[8192];
  int n = recv(client, reqBuf, sizeof(reqBuf) - 1, 0);
  if (n <= 0) {
    closesocket(client);
    return 0;
  }
  reqBuf[n] = '\0';

  std::string req(reqBuf, (size_t)n);
  size_t lineEnd = req.find("\r\n");
  std::string firstLine = (lineEnd != std::string::npos) ? req.substr(0, lineEnd) : req;
  size_t sp1 = firstLine.find(' ');
  size_t sp2 = (sp1 != std::string::npos) ? firstLine.find(' ', sp1 + 1) : std::string::npos;
  std::string target = (sp1 != std::string::npos && sp2 != std::string::npos)
                           ? firstLine.substr(sp1 + 1, sp2 - sp1 - 1)
                           : "/";

  if (target.compare(0, 5, "/api/") == 0) {
    std::wstring rangeW;
    size_t rPos = req.find("\r\nRange:");
    if (rPos == std::string::npos) rPos = req.find("\r\nrange:");
    if (rPos != std::string::npos) {
      size_t vStart = rPos + 8;
      while (vStart < req.size() && req[vStart] == ' ') vStart++;
      size_t vEnd = req.find("\r\n", vStart);
      if (vEnd != std::string::npos) {
        rangeW = utf8_to_wide(req.substr(vStart, vEnd - vStart));
      }
    }
    HttpResult apiRes = process_api_request("https://app.vybemusic.local" + target, rangeW);
    char hdr[1024];
    int hlen = snprintf(
        hdr,
        sizeof(hdr),
        "HTTP/1.1 %d OK\r\nContent-Type: %s\r\nContent-Length: %zu\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n",
        apiRes.statusCode > 0 ? apiRes.statusCode : 503,
        apiRes.contentType.empty() ? "application/json" : apiRes.contentType.c_str(),
        apiRes.body.size());
    send_all(client, hdr, (size_t)hlen);
    if (!apiRes.body.empty()) {
      send_all(client, (const char *)apiRes.body.data(), apiRes.body.size());
    }
    closesocket(client);
    return 0;
  }

  size_t qPos = target.find('?');
  std::string relPath = (qPos != std::string::npos) ? target.substr(0, qPos) : target;
  relPath = url_decode(relPath);
  if (relPath.empty() || relPath == "/") relPath = "/index.html";
  if (relPath.find("..") != std::string::npos) relPath = "/index.html";

  std::wstring relW = utf8_to_wide(relPath);
  for (size_t i = 0; i < relW.size(); i++) {
    if (relW[i] == L'/') relW[i] = L'\\';
  }
  std::wstring fullPath = std::wstring(g_appDir) + relW;
  if (!file_exists_w(fullPath.c_str())) {
    fullPath = std::wstring(g_appDir) + L"\\index.html";
    relPath = "/index.html";
  }

  HANDLE hFile = CreateFileW(fullPath.c_str(), GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, NULL);
  if (hFile != INVALID_HANDLE_VALUE) {
    LARGE_INTEGER fSize;
    GetFileSizeEx(hFile, &fSize);
    size_t len = (size_t)fSize.QuadPart;
    std::vector<char> data(len);
    DWORD readBytes = 0;
    if (len > 0) ReadFile(hFile, data.data(), (DWORD)len, &readBytes, NULL);
    CloseHandle(hFile);

    char hdr[512];
    int hlen = snprintf(
        hdr,
        sizeof(hdr),
        "HTTP/1.1 200 OK\r\nContent-Type: %s\r\nContent-Length: %zu\r\nConnection: close\r\n\r\n",
        mime_type_for_path(relPath),
        (size_t)readBytes);
    send_all(client, hdr, (size_t)hlen);
    if (readBytes > 0) send_all(client, data.data(), (size_t)readBytes);
  } else {
    const char *notFound = "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
    send_all(client, notFound, strlen(notFound));
  }

  closesocket(client);
  return 0;
}

static volatile bool g_fallbackServerRunning = false;
static SOCKET g_fallbackListenSock = INVALID_SOCKET;

static DWORD WINAPI fallback_accept_thread(LPVOID) {
  while (g_fallbackServerRunning && g_fallbackListenSock != INVALID_SOCKET) {
    SOCKET c = accept(g_fallbackListenSock, NULL, NULL);
    if (c == INVALID_SOCKET) break;
    HANDLE t = CreateThread(NULL, 0, fallback_client_thread, (LPVOID)(UINT_PTR)c, 0, NULL);
    if (t) CloseHandle(t);
    else closesocket(c);
  }
  return 0;
}

static void run_inprocess_fallback_app() {
  if (g_fallbackLaunched) return;
  g_fallbackLaunched = true;

  WSADATA wsa;
  if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0) return;

  SOCKET s = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
  if (s == INVALID_SOCKET) {
    WSACleanup();
    return;
  }

  struct sockaddr_in addr;
  ZeroMemory(&addr, sizeof(addr));
  addr.sin_family = AF_INET;
  addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
  addr.sin_port = htons(0); /* OS picks a guaranteed-free ephemeral port */

  if (bind(s, (struct sockaddr *)&addr, sizeof(addr)) != 0 || listen(s, 32) != 0) {
    closesocket(s);
    WSACleanup();
    return;
  }

  int addrLen = sizeof(addr);
  getsockname(s, (struct sockaddr *)&addr, &addrLen);
  int boundPort = ntohs(addr.sin_port);

  g_fallbackListenSock = s;
  g_fallbackServerRunning = true;
  HANDLE acceptThread = CreateThread(NULL, 0, fallback_accept_thread, NULL, 0, NULL);

  wchar_t appUrl[128] = {0};
  _snwprintf(appUrl, 127, L"http://127.0.0.1:%d/index.html?desktop=1", boundPort);

  wchar_t pf[MAX_PATH] = {0};
  wchar_t pf86[MAX_PATH] = {0};
  wchar_t local[MAX_PATH] = {0};
  GetEnvironmentVariableW(L"ProgramFiles", pf, MAX_PATH);
  GetEnvironmentVariableW(L"ProgramFiles(x86)", pf86, MAX_PATH);
  GetEnvironmentVariableW(L"LOCALAPPDATA", local, MAX_PATH);

  wchar_t candidates[7][MAX_PATH];
  int count = 0;
  if (pf86[0]) _snwprintf(candidates[count++], MAX_PATH - 1, L"%ls\\Microsoft\\Edge\\Application\\msedge.exe", pf86);
  if (pf[0]) _snwprintf(candidates[count++], MAX_PATH - 1, L"%ls\\Microsoft\\Edge\\Application\\msedge.exe", pf);
  if (pf[0]) _snwprintf(candidates[count++], MAX_PATH - 1, L"%ls\\Google\\Chrome\\Application\\chrome.exe", pf);
  if (pf86[0]) _snwprintf(candidates[count++], MAX_PATH - 1, L"%ls\\Google\\Chrome\\Application\\chrome.exe", pf86);
  if (local[0]) _snwprintf(candidates[count++], MAX_PATH - 1, L"%ls\\Google\\Chrome\\Application\\chrome.exe", local);
  if (pf[0]) _snwprintf(candidates[count++], MAX_PATH - 1, L"%ls\\BraveSoftware\\Brave-Browser\\Application\\brave.exe", pf);
  if (local[0]) _snwprintf(candidates[count++], MAX_PATH - 1, L"%ls\\BraveSoftware\\Brave-Browser\\Application\\brave.exe", local);

  for (int i = 0; i < count; i++) {
    candidates[i][MAX_PATH - 1] = L'\0';
    if (file_exists_w(candidates[i])) {
      wchar_t cmd[2048] = {0};
      _snwprintf(
          cmd,
          2047,
          L"\"%ls\" --app=\"%ls\" --user-data-dir=\"%ls\" --window-size=1280,820 "
          L"--no-first-run --no-default-browser-check",
          candidates[i],
          appUrl,
          g_userDataDir);

      STARTUPINFOW si;
      PROCESS_INFORMATION pi;
      ZeroMemory(&si, sizeof(si));
      ZeroMemory(&pi, sizeof(pi));
      si.cb = sizeof(si);
      if (CreateProcessW(candidates[i], cmd, NULL, NULL, FALSE, 0, NULL, g_installDir, &si, &pi)) {
        WaitForSingleObject(pi.hProcess, INFINITE);
        CloseHandle(pi.hProcess);
        CloseHandle(pi.hThread);
        break;
      }
    }
  }

  g_fallbackServerRunning = false;
  closesocket(g_fallbackListenSock);
  g_fallbackListenSock = INVALID_SOCKET;
  if (acceptThread) {
    WaitForSingleObject(acceptThread, 2000);
    CloseHandle(acceptThread);
  }
  WSACleanup();
}

/* ============================================================================
 * Native Win32 Window Procedure & Entry Point
 * ============================================================================ */

static void apply_dark_title_bar(HWND hwnd) {
  BOOL useDarkMode = TRUE;
  if (FAILED(DwmSetWindowAttribute(hwnd, 20, &useDarkMode, sizeof(useDarkMode)))) {
    DwmSetWindowAttribute(hwnd, 19, &useDarkMode, sizeof(useDarkMode));
  }
}

static LRESULT CALLBACK VybeWndProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
  switch (msg) {
    case WM_SIZE:
      resize_webview_to_window();
      return 0;

    case WM_GETMINMAXINFO: {
      MINMAXINFO *mmi = (MINMAXINFO *)lParam;
      if (mmi) {
        mmi->ptMinTrackSize.x = 860;
        mmi->ptMinTrackSize.y = 580;
      }
      return 0;
    }

    case WM_VYBE_API_COMPLETE:
      complete_api_request_on_ui_thread((ApiRequestContext *)lParam);
      return 0;

    case WM_VYBE_WEBVIEW_FAILED:
      ShowWindow(hwnd, SW_HIDE);
      g_shuttingDown = true;
      DestroyWindow(hwnd);
      run_inprocess_fallback_app();
      return 0;

    case WM_DESTROY:
      g_shuttingDown = true;
      if (g_controller) {
        g_controller->Close();
        g_controller->Release();
        g_controller = NULL;
      }
      if (g_webview) {
        g_webview->Release();
        g_webview = NULL;
      }
      if (g_env) {
        g_env->Release();
        g_env = NULL;
      }
      PostQuitMessage(0);
      return 0;

    default:
      return DefWindowProcW(hwnd, msg, wParam, lParam);
  }
}

int WINAPI wWinMain(HINSTANCE hInstance, HINSTANCE hPrevInstance, PWSTR lpCmdLine, int nCmdShow) {
  (void)hPrevInstance;
  (void)lpCmdLine;

  /* Single-instance check: focus existing Vybe Music desktop window if already open */
  HANDLE hMutex = CreateMutexW(NULL, TRUE, VYBE_MUTEX_NAME);
  if (hMutex && GetLastError() == ERROR_ALREADY_EXISTS) {
    HWND existing = FindWindowW(VYBE_WINDOW_CLASS, NULL);
    if (existing) {
      if (IsIconic(existing)) ShowWindow(existing, SW_RESTORE);
      SetForegroundWindow(existing);
    }
    CloseHandle(hMutex);
    return 0;
  }

  /* Crisp HiDPI rendering on Windows 10/11 laptops */
  HMODULE user32 = GetModuleHandleW(L"user32.dll");
  if (user32) {
    PFN_SetProcessDpiAwarenessContext setDpi =
        reinterpret_cast<PFN_SetProcessDpiAwarenessContext>(
            reinterpret_cast<void *>(GetProcAddress(user32, "SetProcessDpiAwarenessContext")));
    if (setDpi) {
      setDpi((HANDLE)(INT_PTR)-4);
    }
  }

  resolve_install_paths();

  HRESULT comHr = CoInitializeEx(NULL, COINIT_APARTMENTTHREADED);

  HBRUSH darkBrush = CreateSolidBrush(RGB(11, 12, 15));
  HICON appIcon = (HICON)LoadImageW(
      hInstance, MAKEINTRESOURCEW(1), IMAGE_ICON, GetSystemMetrics(SM_CXICON), GetSystemMetrics(SM_CYICON), 0);
  HICON appIconSm = (HICON)LoadImageW(
      hInstance, MAKEINTRESOURCEW(1), IMAGE_ICON, GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON), 0);

  WNDCLASSEXW wc;
  ZeroMemory(&wc, sizeof(wc));
  wc.cbSize = sizeof(wc);
  wc.style = CS_HREDRAW | CS_VREDRAW;
  wc.lpfnWndProc = VybeWndProc;
  wc.hInstance = hInstance;
  wc.hIcon = appIcon;
  wc.hIconSm = appIconSm;
  wc.hCursor = LoadCursorW(NULL, IDC_ARROW);
  wc.hbrBackground = darkBrush;
  wc.lpszClassName = VYBE_WINDOW_CLASS;

  RegisterClassExW(&wc);

  RECT workArea = {0, 0, 1280, 820};
  SystemParametersInfoW(SPI_GETWORKAREA, 0, &workArea, 0);
  int workW = workArea.right - workArea.left;
  int workH = workArea.bottom - workArea.top;
  int winW = (workW > 1320) ? 1280 : (workW - 48);
  int winH = (workH > 860) ? 820 : (workH - 48);
  if (winW < 920) winW = 920;
  if (winH < 620) winH = 620;
  int posX = workArea.left + (workW - winW) / 2;
  int posY = workArea.top + (workH - winH) / 2;

  g_hwnd = CreateWindowExW(
      0,
      VYBE_WINDOW_CLASS,
      VYBE_WINDOW_TITLE,
      WS_OVERLAPPEDWINDOW,
      posX,
      posY,
      winW,
      winH,
      NULL,
      NULL,
      hInstance,
      NULL);

  if (!g_hwnd) {
    run_inprocess_fallback_app();
    if (darkBrush) DeleteObject(darkBrush);
    if (SUCCEEDED(comHr)) CoUninitialize();
    if (hMutex) CloseHandle(hMutex);
    return 0;
  }

  apply_dark_title_bar(g_hwnd);
  if (appIcon) SendMessageW(g_hwnd, WM_SETICON, ICON_BIG, (LPARAM)appIcon);
  if (appIconSm) SendMessageW(g_hwnd, WM_SETICON, ICON_SMALL, (LPARAM)appIconSm);

  if (!init_embedded_webview2()) {
    DestroyWindow(g_hwnd);
    g_hwnd = NULL;
    run_inprocess_fallback_app();
  } else {
    ShowWindow(g_hwnd, nCmdShow ? nCmdShow : SW_SHOWNORMAL);
    UpdateWindow(g_hwnd);

    MSG msg;
    while (GetMessageW(&msg, NULL, 0, 0) > 0) {
      TranslateMessage(&msg);
      DispatchMessageW(&msg);
    }
  }

  if (g_webview2Dll) {
    FreeLibrary(g_webview2Dll);
    g_webview2Dll = NULL;
  }
  if (darkBrush) DeleteObject(darkBrush);
  if (SUCCEEDED(comHr)) CoUninitialize();
  if (hMutex) CloseHandle(hMutex);
  return 0;
}
