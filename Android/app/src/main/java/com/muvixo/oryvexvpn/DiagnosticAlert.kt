package com.muvixo.oryvexvpn

enum class DiagnosticAlertTone { Error, Warning, Info, Success }

enum class DiagnosticAlertCode {
    VpnConflictTimeout,
    WarpNoEndpoint,
    DohBlocked,
    CensoredDns,
    RemoteSharePortConflict,
    RealConnectivityFailed,
    FirefoxSignInRequired,
    ProtonSignInRequired,
    CoreStartFailed,
}

enum class DiagnosticAlertActionId {
    RetryConnect,
    OpenFree,
    OpenWarpTools,
    OpenServers,
    OpenSettings,
    OpenLogs,
    Dismiss,
}

data class DiagnosticAlertAction(
    val id: DiagnosticAlertActionId,
    val labelRes: Int,
    val primary: Boolean = false,
)

data class DiagnosticAlert(
    val code: DiagnosticAlertCode,
    val tone: DiagnosticAlertTone,
    val titleRes: Int,
    val messageRes: Int,
    val detail: String? = null,
    val actions: List<DiagnosticAlertAction>,
    val timestamp: Long = System.currentTimeMillis(),
)

object DiagnosticClassifier {
    /**
     * Classifies a VPN or WARP failure message into a structured SweetAlert modal
     * with clear human-readable guidance and one-click recovery actions.
     */
    fun fromError(raw: String, isWarpSelected: Boolean, foxSignInLocalized: String? = null): DiagnosticAlert {
        val lower = raw.lowercase()
        val trimmed = raw.trim()
        val isFirefoxSignIn = (foxSignInLocalized != null && trimmed == foxSignInLocalized.trim()) ||
            ("firefox vpn" in lower && ("sign in" in lower || "وارد" in lower || "войдите" in lower || "登录" in lower))
        val isProtonSignIn = "proton" in lower && ("sign in" in lower || "وارد" in lower || "войдите" in lower || "登录" in lower)
        return when {
            isFirefoxSignIn -> DiagnosticAlert(
                code = DiagnosticAlertCode.FirefoxSignInRequired,
                tone = DiagnosticAlertTone.Info,
                titleRes = R.string.alert_firefox_signin_title,
                messageRes = R.string.alert_firefox_signin_body,
                detail = null,
                actions = listOf(
                    DiagnosticAlertAction(DiagnosticAlertActionId.OpenFree, R.string.alert_action_signin_firefox, primary = true),
                ),
            )

            isProtonSignIn -> DiagnosticAlert(
                code = DiagnosticAlertCode.ProtonSignInRequired,
                tone = DiagnosticAlertTone.Info,
                titleRes = R.string.alert_proton_signin_title,
                messageRes = R.string.alert_proton_signin_body,
                detail = null,
                actions = listOf(
                    DiagnosticAlertAction(DiagnosticAlertActionId.OpenFree, R.string.alert_action_signin_proton, primary = true),
                ),
            )

            "real_connectivity_failed" in lower -> DiagnosticAlert(
                code = DiagnosticAlertCode.RealConnectivityFailed,
                tone = DiagnosticAlertTone.Error,
                titleRes = R.string.alert_real_conn_title,
                messageRes = R.string.alert_real_conn_body,
                detail = raw.removePrefix("REAL_CONNECTIVITY_FAILED:").trim().ifEmpty { null },
                actions = listOf(
                    DiagnosticAlertAction(DiagnosticAlertActionId.RetryConnect, R.string.alert_action_retry, primary = true),
                    DiagnosticAlertAction(DiagnosticAlertActionId.OpenServers, R.string.alert_action_switch_server),
                    DiagnosticAlertAction(DiagnosticAlertActionId.OpenLogs, R.string.alert_action_view_logs),
                ),
            )

            isWarpSelected ||
                "masque" in lower ||
                "no clean endpoint" in lower ||
                "no usable masque" in lower ||
                "warp" in lower -> DiagnosticAlert(
                code = DiagnosticAlertCode.WarpNoEndpoint,
                tone = DiagnosticAlertTone.Error,
                titleRes = R.string.alert_warp_no_endpoint_title,
                messageRes = R.string.alert_warp_no_endpoint_body,
                detail = raw,
                actions = listOf(
                    DiagnosticAlertAction(DiagnosticAlertActionId.OpenWarpTools, R.string.alert_action_scan_warp, primary = true),
                    DiagnosticAlertAction(DiagnosticAlertActionId.OpenServers, R.string.alert_action_switch_server),
                    DiagnosticAlertAction(DiagnosticAlertActionId.OpenLogs, R.string.alert_action_view_logs),
                ),
            )

            "tun" in lower ||
                "timeout" in lower ||
                "not become ready" in lower ||
                "another vpn" in lower ||
                "tailscale" in lower -> DiagnosticAlert(
                code = DiagnosticAlertCode.VpnConflictTimeout,
                tone = DiagnosticAlertTone.Error,
                titleRes = R.string.alert_tun_timeout_title,
                messageRes = R.string.alert_tun_timeout_body,
                detail = raw,
                actions = listOf(
                    DiagnosticAlertAction(DiagnosticAlertActionId.RetryConnect, R.string.alert_action_retry, primary = true),
                    DiagnosticAlertAction(DiagnosticAlertActionId.OpenSettings, R.string.alert_action_settings),
                    DiagnosticAlertAction(DiagnosticAlertActionId.OpenLogs, R.string.alert_action_view_logs),
                ),
            )

            "10.10.34." in lower || "dns" in lower -> DiagnosticAlert(
                code = DiagnosticAlertCode.DohBlocked,
                tone = DiagnosticAlertTone.Warning,
                titleRes = R.string.alert_dns_issue_title,
                messageRes = R.string.alert_dns_issue_body,
                detail = raw,
                actions = listOf(
                    DiagnosticAlertAction(DiagnosticAlertActionId.OpenSettings, R.string.alert_action_settings, primary = true),
                    DiagnosticAlertAction(DiagnosticAlertActionId.Dismiss, R.string.alert_action_got_it),
                ),
            )

            else -> DiagnosticAlert(
                code = DiagnosticAlertCode.CoreStartFailed,
                tone = DiagnosticAlertTone.Error,
                titleRes = R.string.alert_core_failed_title,
                messageRes = R.string.alert_core_failed_body,
                detail = raw,
                actions = listOf(
                    DiagnosticAlertAction(DiagnosticAlertActionId.RetryConnect, R.string.alert_action_retry, primary = true),
                    DiagnosticAlertAction(DiagnosticAlertActionId.OpenLogs, R.string.alert_action_view_logs),
                ),
            )
        }
    }
}
