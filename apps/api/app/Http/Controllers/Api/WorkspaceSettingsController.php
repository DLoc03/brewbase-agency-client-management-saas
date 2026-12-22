<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\UpdateWorkspaceSettingsRequest;
use App\Http\Requests\Settings\UploadLogoRequest;
use App\Http\Requests\Settings\UploadPaymentQrRequest;
use App\Models\Agency;
use App\Support\AgencyLogoStore;
use App\Support\BaseCurrencyGuard;
use App\Support\PaymentQrStore;
use App\Support\Tenant;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Workspace Settings (docs/WORKSPACE_SETTINGS_CONTRACT.md, DEC-034):
 * the current agency's general settings and payment presentation.
 * The agency always comes from the tenant context of the token —
 * no agency id is ever accepted from the client (DEC-018 rule 1).
 * `payment_qr_path` is storage-internal and never serialized; the
 * API only exposes whether a QR image is present, and the image
 * itself through the authenticated stream endpoints. The branding
 * logo (BE-021) follows the same rule for `logo_path`; the brand
 * colour is a plain display value and IS serialized.
 */
class WorkspaceSettingsController extends Controller
{
    /** Any active staff membership may read its own workspace settings. */
    public function show(): JsonResponse
    {
        return response()->json(['data' => $this->payload($this->agency())]);
    }

    public function update(UpdateWorkspaceSettingsRequest $request): JsonResponse
    {
        $agency = $this->agency();
        // Once invoices/expenses/snapshotted hours exist, changing
        // base_currency would only relabel history: 422
        // BASE_CURRENCY_LOCKED, and nothing else in the payload is
        // applied either. Resubmitting the current currency (the
        // form always sends it) stays allowed.
        BaseCurrencyGuard::guard($agency, $request->validated('base_currency'));
        $agency->update($request->validated());

        return response()->json(['data' => $this->payload($agency)]);
    }

    /** Upload or replace the single payment QR image. */
    public function uploadQr(UploadPaymentQrRequest $request): JsonResponse
    {
        $agency = $this->agency();
        PaymentQrStore::store($request->file('file'), $agency);

        return response()->json(['data' => ['payment_qr' => $this->qrPayload($agency)]]);
    }

    /** Remove the QR image (physical file + column). Idempotent. */
    public function destroyQr(): JsonResponse
    {
        $agency = $this->agency();
        PaymentQrStore::delete($agency);

        return response()->json(['data' => ['payment_qr' => $this->qrPayload($agency)]]);
    }

    /** Stream the QR image to staff of the same agency. */
    public function showQr(): StreamedResponse
    {
        return $this->stream($this->agency());
    }

    /** Upload or replace the single branding logo image (BE-021). */
    public function uploadLogo(UploadLogoRequest $request): JsonResponse
    {
        $agency = $this->agency();
        AgencyLogoStore::store($request->file('file'), $agency);

        return response()->json(['data' => ['logo' => $this->logoPayload($agency)]]);
    }

    /** Remove the logo image (physical file + column). Idempotent. */
    public function destroyLogo(): JsonResponse
    {
        $agency = $this->agency();
        AgencyLogoStore::delete($agency);

        return response()->json(['data' => ['logo' => $this->logoPayload($agency)]]);
    }

    /** Stream the logo image to staff of the same agency. */
    public function showLogo(): StreamedResponse
    {
        return $this->streamLogo($this->agency());
    }

    /** Shared stream used by the staff and Portal logo endpoints. */
    public function streamLogo(Agency $agency): StreamedResponse
    {
        $path = AgencyLogoStore::presentPath($agency);
        abort_if($path === null, 404);

        $disk = AgencyLogoStore::disk();

        return $disk->response($path, null, [
            'Content-Type' => $disk->mimeType($path) ?: 'application/octet-stream',
        ]);
    }

    /** Shared stream used by the staff and Portal QR endpoints. */
    public function stream(Agency $agency): StreamedResponse
    {
        $path = PaymentQrStore::presentPath($agency);
        abort_if($path === null, 404);

        $disk = PaymentQrStore::disk();

        return $disk->response($path, null, [
            'Content-Type' => $disk->mimeType($path) ?: 'application/octet-stream',
        ]);
    }

    private function agency(): Agency
    {
        return Agency::findOrFail(Tenant::id());
    }

    /** @return array<string, mixed> */
    private function payload(Agency $agency): array
    {
        return [
            'name' => $agency->name,
            'slug' => $agency->slug,
            'base_currency' => $agency->base_currency,
            'timezone' => $agency->timezone,
            // Same shape as AgencyPaymentDetailsController::payload so
            // the Settings screen reuses one payment block (FIX-031).
            'payment_details' => [
                'id' => $agency->id,
                'bank_name' => $agency->bank_name,
                'bank_account_number' => $agency->bank_account_number,
                'bank_account_holder' => $agency->bank_account_holder,
                'vietqr_payload' => $agency->vietqr_payload,
            ],
            'payment_qr' => $this->qrPayload($agency),
            // Portal branding (BE-021, DEC-039): the brand colour is
            // a plain display value (the Portal session payload
            // exposes it too); the logo path stays internal — only
            // its presence + the stream URL are exposed, like the QR.
            'brand_color' => $agency->brand_color,
            'logo' => $this->logoPayload($agency),
        ];
    }

    /** @return array<string, mixed> */
    private function logoPayload(Agency $agency): array
    {
        return [
            'present' => AgencyLogoStore::presentPath($agency) !== null,
            'url' => '/api/v1/agencies/current/logo',
        ];
    }

    /** @return array<string, mixed> */
    private function qrPayload(Agency $agency): array
    {
        return [
            'present' => PaymentQrStore::presentPath($agency) !== null,
            'url' => '/api/v1/agencies/current/payment-qr',
        ];
    }
}
