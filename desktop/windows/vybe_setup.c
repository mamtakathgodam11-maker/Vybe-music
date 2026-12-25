#define COBJMACROS
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shlobj.h>
#include <objbase.h>
#include <stdio.h>
#include <string.h>

/* ============================================================================
 * Vybe Music — Ultra-Minimal 64-bit Windows Desktop Installer
 *
 * Matches the proven-clean 4-DLL Windows 10/11 footprint:
 * - Imports ONLY: KERNEL32.dll, msvcrt.dll, ole32.dll, SHELL32.dll
 * - Zero CreateThread, zero custom WndProc, zero ShellExecuteA, zero GDI/USER32
 * - Zero PE overlay (exact section-aligned compiler output)
 * - Zero --user-data-dir (uses existing browser profile -> zero Google login)
 * - Creates Desktop & Start Menu shortcuts and opens Vybe Music in standalone
 *   desktop app window mode (--app=".../?desktop=1").
 * ============================================================================ */

/*
 * Fixed 512-byte configuration slot patched in-place at download time by the
 * Vybe Music server with the live app URL. No bytes are ever appended past
 * the end of the PE sections.
 */
static const volatile char VYBE_CONFIG_SLOT[512] =
    "VYBE_APP_URL_SLOT=http://localhost:3000/?desktop=1";

static int file_exists_a(const char *path) {
  if (!path || !path[0]) return 0;
  DWORD attrs = GetFileAttributesA(path);
  return (attrs != INVALID_FILE_ATTRIBUTES) && !(attrs & FILE_ATTRIBUTE_DIRECTORY);
}

static void extract_launch_url(char *out, size_t out_size) {
  const char *prefix = "VYBE_APP_URL_SLOT=";
  size_t prefix_len = strlen(prefix);
  char buf[512];
  for (size_t i = 0; i < sizeof(buf); i++) {
    buf[i] = VYBE_CONFIG_SLOT[i];
  }
  buf[sizeof(buf) - 1] = '\0';

  if (strncmp(buf, prefix, prefix_len) == 0 && buf[prefix_len] != '\0') {
    snprintf(out, out_size, "%s", buf + prefix_len);
  } else {
    snprintf(out, out_size, "http://localhost:3000/?desktop=1");
  }
}

static int find_chromium_browser(char *out_path, size_t out_size) {
  char pf[MAX_PATH] = {0};
  char pf86[MAX_PATH] = {0};
  char local[MAX_PATH] = {0};

  GetEnvironmentVariableA("ProgramFiles", pf, MAX_PATH);
  GetEnvironmentVariableA("ProgramFiles(x86)", pf86, MAX_PATH);
  GetEnvironmentVariableA("LOCALAPPDATA", local, MAX_PATH);

  char candidates[8][MAX_PATH];
  int count = 0;

  if (pf[0]) snprintf(candidates[count++], MAX_PATH, "%s\\Google\\Chrome\\Application\\chrome.exe", pf);
  if (pf86[0]) snprintf(candidates[count++], MAX_PATH, "%s\\Google\\Chrome\\Application\\chrome.exe", pf86);
  if (local[0]) snprintf(candidates[count++], MAX_PATH, "%s\\Google\\Chrome\\Application\\chrome.exe", local);
  if (pf86[0]) snprintf(candidates[count++], MAX_PATH, "%s\\Microsoft\\Edge\\Application\\msedge.exe", pf86);
  if (pf[0]) snprintf(candidates[count++], MAX_PATH, "%s\\Microsoft\\Edge\\Application\\msedge.exe", pf);
  if (pf[0]) snprintf(candidates[count++], MAX_PATH, "%s\\BraveSoftware\\Brave-Browser\\Application\\brave.exe", pf);
  if (local[0]) snprintf(candidates[count++], MAX_PATH, "%s\\BraveSoftware\\Brave-Browser\\Application\\brave.exe", local);

  for (int i = 0; i < count; i++) {
    if (file_exists_a(candidates[i])) {
      snprintf(out_path, out_size, "%s", candidates[i]);
      return 1;
    }
  }
  return 0;
}

static void create_app_shortcut(
    const char *lnk_path,
    const char *target_exe,
    const char *args,
    const char *icon_path) {
  IShellLinkA *psl = NULL;
  HRESULT hr = CoCreateInstance(
      &CLSID_ShellLink,
      NULL,
      CLSCTX_INPROC_SERVER,
      &IID_IShellLinkA,
      (void **)&psl);
  if (FAILED(hr) || !psl) return;

  IShellLinkA_SetPath(psl, target_exe);
  if (args && args[0]) {
    IShellLinkA_SetArguments(psl, args);
  }
  IShellLinkA_SetDescription(psl, "Vybe Music - Free, Ad-Free Music Streaming");
  if (icon_path && icon_path[0]) {
    IShellLinkA_SetIconLocation(psl, icon_path, 0);
  }

  IPersistFile *ppf = NULL;
  hr = IShellLinkA_QueryInterface(psl, &IID_IPersistFile, (void **)&ppf);
  if (SUCCEEDED(hr) && ppf) {
    WCHAR wide_path[MAX_PATH];
    if (MultiByteToWideChar(CP_ACP, 0, lnk_path, -1, wide_path, MAX_PATH) > 0) {
      IPersistFile_Save(ppf, wide_path, TRUE);
    }
    IPersistFile_Release(ppf);
  }
  IShellLinkA_Release(psl);
}

int WINAPI WinMain(HINSTANCE hInstance, HINSTANCE hPrevInstance, LPSTR lpCmdLine, int nCmdShow) {
  (void)hInstance;
  (void)hPrevInstance;
  (void)lpCmdLine;
  (void)nCmdShow;

  char launch_url[512] = {0};
  extract_launch_url(launch_url, sizeof(launch_url));

  char browser_exe[MAX_PATH] = {0};
  int has_browser = find_chromium_browser(browser_exe, sizeof(browser_exe));

  char self_exe[MAX_PATH] = {0};
  GetModuleFileNameA(NULL, self_exe, MAX_PATH);

  char app_args[768];
  snprintf(app_args, sizeof(app_args), "--app=\"%s\" --window-size=1280,820 --class=VybeMusic", launch_url);

  if (has_browser) {
    /* Create Desktop & Start Menu shortcuts using standard Windows COM ShellLink */
    HRESULT hr = CoInitializeEx(NULL, COINIT_APARTMENTTHREADED);
    if (SUCCEEDED(hr)) {
      const char *icon_src = file_exists_a(self_exe) ? self_exe : browser_exe;

      char desktop_dir[MAX_PATH] = {0};
      if (SUCCEEDED(SHGetFolderPathA(NULL, CSIDL_DESKTOPDIRECTORY, NULL, 0, desktop_dir)) && desktop_dir[0]) {
        char desktop_lnk[MAX_PATH];
        snprintf(desktop_lnk, sizeof(desktop_lnk), "%s\\Vybe Music.lnk", desktop_dir);
        create_app_shortcut(desktop_lnk, browser_exe, app_args, icon_src);
      }

      char programs_dir[MAX_PATH] = {0};
      if (SUCCEEDED(SHGetFolderPathA(NULL, CSIDL_PROGRAMS, NULL, 0, programs_dir)) && programs_dir[0]) {
        char programs_lnk[MAX_PATH];
        snprintf(programs_lnk, sizeof(programs_lnk), "%s\\Vybe Music.lnk", programs_dir);
        create_app_shortcut(programs_lnk, browser_exe, app_args, icon_src);
      }
      CoUninitialize();
    }

    /* Launch standalone desktop window directly via CreateProcessA (no ShellExecuteA, no cmd) */
    char cmd_line[1200];
    snprintf(cmd_line, sizeof(cmd_line), "\"%s\" %s", browser_exe, app_args);

    STARTUPINFOA si;
    PROCESS_INFORMATION pi;
    ZeroMemory(&si, sizeof(si));
    ZeroMemory(&pi, sizeof(pi));
    si.cb = sizeof(si);

    if (CreateProcessA(browser_exe, cmd_line, NULL, NULL, FALSE, 0, NULL, NULL, &si, &pi)) {
      CloseHandle(pi.hProcess);
      CloseHandle(pi.hThread);
    }
  } else {
    /* Fallback: launch default browser cleanly if Chrome/Edge/Brave are not present */
    char cmd_line[768];
    snprintf(cmd_line, sizeof(cmd_line), "explorer.exe \"%s\"", launch_url);
    STARTUPINFOA si;
    PROCESS_INFORMATION pi;
    ZeroMemory(&si, sizeof(si));
    ZeroMemory(&pi, sizeof(pi));
    si.cb = sizeof(si);
    if (CreateProcessA(NULL, cmd_line, NULL, NULL, FALSE, 0, NULL, NULL, &si, &pi)) {
      CloseHandle(pi.hProcess);
      CloseHandle(pi.hThread);
    }
  }

  return 0;
}
