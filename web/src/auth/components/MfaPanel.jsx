import { useCallback, useEffect, useState } from 'react';
import { startRegistration } from '@simplewebauthn/browser';
import * as mfaApi from '../services/mfa-api.js';
import MfaMethods from './MfaMethods.jsx';

/**
 * Container for MFA management. It owns the state and talks to the auth API;
 * MfaMethods stays presentational. Lives in auth/ because MFA is an auth
 * concern — Settings only hosts it as a tab.
 */
export default function MfaPanel({ onSuccess, onError }) {
  const [methods, setMethods] = useState([]);
  const [totpEnroll, setTotpEnroll] = useState(null);
  const [totpCode, setTotpCode] = useState('');
  const [totpLabel, setTotpLabel] = useState('');
  const [faceMode, setFaceMode] = useState(false);
  const [faceBusy, setFaceBusy] = useState(false);
  const [deleteDialog, setDeleteDialog] = useState(null);

  const loadMethods = useCallback(async () => {
    const { status, data } = await mfaApi.listMethods();
    if (status === 200) setMethods(data.methods);
  }, []);

  useEffect(() => {
    loadMethods();
  }, [loadMethods]);

  async function startTotp() {
    const { status, data } = await mfaApi.manageTotpStart();
    if (status !== 200) return onError(data?.error || 'Error');
    setTotpEnroll(data);
    setTotpCode('');
    setTotpLabel('');
  }

  async function verifyTotp(e) {
    e.preventDefault();
    const { status, data } = await mfaApi.manageTotpVerify({
      code: totpCode,
      secret: totpEnroll.secret,
      label: totpLabel || 'Authenticator App',
    });
    if (status !== 200) return onError(data?.error || 'Codigo invalido');
    onSuccess('TOTP agregado');
    setTotpEnroll(null);
    loadMethods();
  }

  async function startWebAuthn() {
    try {
      const optRes = await mfaApi.manageWebAuthnOptions();
      if (optRes.status !== 200) throw new Error(optRes.data?.error || 'Error');
      const attestation = await startRegistration({ optionsJSON: optRes.data });
      const verifyRes = await mfaApi.manageWebAuthnVerify(attestation, 'Passkey');
      if (verifyRes.status !== 200) throw new Error(verifyRes.data?.error || 'Error');
      onSuccess('Passkey agregada');
      loadMethods();
    } catch (err) {
      onError(err.message);
    }
  }

  /** Receives the real descriptor FaceScanner extracted from the camera. */
  async function addFace(descriptor) {
    setFaceBusy(true);
    try {
      const { status, data } = await mfaApi.manageFace(descriptor, 'Rostro');
      if (status !== 200) throw new Error(data?.error || 'No se pudo registrar el rostro');
      onSuccess('Rostro agregado');
      setFaceMode(false);
      loadMethods();
    } catch (err) {
      onError(err.message);
    } finally {
      setFaceBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleteDialog) return;
    const { type, id } = deleteDialog;
    const { status, data } = await mfaApi.deleteMethod(type, id);
    if (status !== 200) return onError(data?.error || 'Error');
    onSuccess('Metodo eliminado');
    setDeleteDialog(null);
    loadMethods();
  }

  return (
    <MfaMethods
      methods={methods}
      totpEnroll={totpEnroll}
      totpCode={totpCode}
      totpLabel={totpLabel}
      faceMode={faceMode}
      faceBusy={faceBusy}
      deleteDialog={deleteDialog}
      onStartTotp={startTotp}
      onVerifyTotp={verifyTotp}
      onStartWebAuthn={startWebAuthn}
      onStartFace={() => setFaceMode(true)}
      onCaptureFace={addFace}
      onCancelFace={() => setFaceMode(false)}
      onFaceError={onError}
      onDelete={setDeleteDialog}
      onCancelDelete={() => setDeleteDialog(null)}
      onConfirmDelete={confirmDelete}
      onTotpCodeChange={(e) => setTotpCode(e.target.value)}
      onTotpLabelChange={(e) => setTotpLabel(e.target.value)}
      onCancelTotp={() => setTotpEnroll(null)}
    />
  );
}
