import { useCallback, useMemo, useState } from 'react';
import { SITE_BASE_URL, SITE_DISPLAY_HOST, buildSiteUrl } from '../../config/siteConfig';
import { WALLET_STATUS_CONNECTED, useInjectedWallet } from '../wallet-lab/useInjectedWallet';
import { formatSignaturePreview, getWalletErrorKey } from '../wallet-lab/walletLabUtils';
import {
  DEFAULT_SIWE_STATEMENT,
  buildSiweMessage,
  createSiweNonce,
  createSiweTimestamps,
  inspectSiweResult,
} from './siweUtils';

const STATUS_SIGNING = 'signing';
const STATUS_SIGNED = 'signed';
const SIWE_RESOURCES = [buildSiteUrl('/ai/manifest.json')];

function getCurrentContext() {
  if (typeof window === 'undefined') {
    return {
      domain: SITE_DISPLAY_HOST,
      uri: buildSiteUrl('/labs/siwe'),
    };
  }

  const origin = window.location.origin || SITE_BASE_URL;

  return {
    domain: window.location.host || SITE_DISPLAY_HOST,
    uri: `${origin}/labs/siwe`,
  };
}

function createFreshMessageFields() {
  return {
    nonce: createSiweNonce(),
    ...createSiweTimestamps(),
  };
}

export function useSiweLab(lang = 'en') {
  const [statement, setStatement] = useState(DEFAULT_SIWE_STATEMENT);
  const [messageFields, setMessageFields] = useState(() => createFreshMessageFields());
  const [signature, setSignature] = useState('');
  const [signedMessage, setSignedMessage] = useState('');
  const [inspection, setInspection] = useState(null);

  const clearSiweSignature = useCallback(() => {
    setSignature('');
    setSignedMessage('');
    setInspection(null);
  }, []);

  const wallet = useInjectedWallet({
    lang,
    preserveStatuses: [WALLET_STATUS_CONNECTED, STATUS_SIGNED],
    onReset: clearSiweSignature,
    onChainChanged: clearSiweSignature,
    onConnected: () => setMessageFields(createFreshMessageFields()),
  });

  const { account, chainId, connected, selectedProvider, setErrorKey, setStatus } = wallet;

  const context = useMemo(() => getCurrentContext(), []);

  const refreshNonce = useCallback(() => {
    setMessageFields(createFreshMessageFields());
    clearSiweSignature();
    setStatus((currentStatus) =>
      currentStatus === STATUS_SIGNED ? WALLET_STATUS_CONNECTED : currentStatus
    );
  }, [clearSiweSignature, setStatus]);

  const messagePreview = useMemo(() => {
    if (!connected) {
      return '';
    }

    try {
      return buildSiweMessage({
        ...context,
        address: account,
        statement,
        chainId,
        ...messageFields,
        resources: SIWE_RESOURCES,
      });
    } catch {
      return '';
    }
  }, [account, chainId, connected, context, messageFields, statement]);

  const signSiweMessage = useCallback(async () => {
    if (!connected || !selectedProvider?.provider?.request) {
      setErrorKey('errorNoConnection');
      return;
    }

    let message;
    try {
      message = buildSiweMessage({
        ...context,
        address: account,
        statement,
        chainId,
        ...messageFields,
        resources: SIWE_RESOURCES,
      });
    } catch {
      setErrorKey('errorInvalidMessage');
      return;
    }

    setStatus(STATUS_SIGNING);
    setErrorKey('');
    setSignature('');
    setSignedMessage(message);
    setInspection(null);

    try {
      const nextSignature = await selectedProvider.provider.request({
        method: 'personal_sign',
        params: [message, account],
      });
      const normalizedSignature = typeof nextSignature === 'string' ? nextSignature : '';

      setSignature(normalizedSignature);
      setInspection(
        inspectSiweResult({
          message,
          signature: normalizedSignature,
          expectedAddress: account,
          expectedDomain: context.domain,
        })
      );
      setStatus(STATUS_SIGNED);
    } catch (error) {
      setSignedMessage('');
      setErrorKey(getWalletErrorKey(error));
      setStatus(WALLET_STATUS_CONNECTED);
    }
  }, [
    account,
    chainId,
    connected,
    context,
    messageFields,
    selectedProvider,
    setErrorKey,
    setStatus,
    statement,
  ]);

  return {
    account: wallet.account,
    accountPreview: wallet.accountPreview,
    activeChainLabel: wallet.activeChainLabel,
    activeProviderName: wallet.activeProviderName,
    chainId: wallet.chainId,
    connect: wallet.connect,
    connected: wallet.connected,
    context,
    disconnect: wallet.disconnect,
    errorKey: wallet.errorKey,
    expirationTime: messageFields.expirationTime,
    inspection,
    issuedAt: messageFields.issuedAt,
    messagePreview,
    nonce: messageFields.nonce,
    providers: wallet.providers,
    refreshNonce,
    refreshProviders: wallet.refreshProviders,
    selectProvider: wallet.selectProvider,
    selectedProviderId: wallet.selectedProviderId,
    setStatement,
    signSiweMessage,
    signature,
    signaturePreview: formatSignaturePreview(signature),
    signedMessage,
    statement,
    status: wallet.status,
  };
}
