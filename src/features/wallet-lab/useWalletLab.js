import { useCallback, useState } from 'react';
import { SITE_DISPLAY_HOST } from '../../config/siteConfig';
import { WALLET_STATUS_CONNECTED, useInjectedWallet } from './useInjectedWallet';
import {
  ALLOWED_WALLET_LAB_CHAINS,
  buildWalletLabMessage,
  formatSignaturePreview,
  getWalletErrorKey,
  normalizeChainId,
} from './walletLabUtils';

const STATUS_SWITCHING = 'switching';
const STATUS_SIGNING = 'signing';

function getCurrentDomain() {
  if (typeof window === 'undefined') {
    return SITE_DISPLAY_HOST;
  }

  return window.location.host || SITE_DISPLAY_HOST;
}

export function useWalletLab() {
  const [signature, setSignature] = useState('');
  const [signedMessage, setSignedMessage] = useState('');

  const clearSignedArtifact = useCallback(() => {
    setSignature('');
    setSignedMessage('');
  }, []);

  const wallet = useInjectedWallet({
    preserveStatuses: [WALLET_STATUS_CONNECTED],
    onReset: clearSignedArtifact,
  });

  const {
    account,
    connected,
    selectedProvider,
    setChainId,
    setErrorKey,
    setStatus,
  } = wallet;

  const switchChain = useCallback(
    async (nextChainId) => {
      if (!connected || !selectedProvider?.provider?.request) {
        setErrorKey('errorNoConnection');
        return;
      }

      const normalizedChainId = normalizeChainId(nextChainId);
      if (!normalizedChainId) {
        setErrorKey('errorGeneric');
        return;
      }

      setStatus(STATUS_SWITCHING);
      setErrorKey('');

      try {
        await selectedProvider.provider.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: normalizedChainId }],
        });

        const confirmedChainId = await selectedProvider.provider.request({ method: 'eth_chainId' });
        setChainId(normalizeChainId(confirmedChainId) || normalizedChainId);
        setStatus(WALLET_STATUS_CONNECTED);
      } catch (error) {
        setErrorKey(getWalletErrorKey(error));
        setStatus(WALLET_STATUS_CONNECTED);
      }
    },
    [connected, selectedProvider, setChainId, setErrorKey, setStatus]
  );

  const signMessage = useCallback(async () => {
    if (!connected || !selectedProvider?.provider?.request) {
      setErrorKey('errorNoConnection');
      return;
    }

    const message = buildWalletLabMessage({ domain: getCurrentDomain() });

    setStatus(STATUS_SIGNING);
    setErrorKey('');
    setSignature('');
    setSignedMessage(message);

    try {
      const nextSignature = await selectedProvider.provider.request({
        method: 'personal_sign',
        params: [message, account],
      });

      setSignature(typeof nextSignature === 'string' ? nextSignature : '');
      setStatus(WALLET_STATUS_CONNECTED);
    } catch (error) {
      setSignedMessage('');
      setErrorKey(getWalletErrorKey(error));
      setStatus(WALLET_STATUS_CONNECTED);
    }
  }, [account, connected, selectedProvider, setErrorKey, setStatus]);

  return {
    allowedChains: ALLOWED_WALLET_LAB_CHAINS,
    account: wallet.account,
    accountPreview: wallet.accountPreview,
    activeChainLabel: wallet.activeChainLabel,
    activeProviderName: wallet.activeProviderName,
    chainId: wallet.chainId,
    connected: wallet.connected,
    connect: wallet.connect,
    disconnect: wallet.disconnect,
    errorKey: wallet.errorKey,
    providers: wallet.providers,
    refreshProviders: wallet.refreshProviders,
    selectProvider: wallet.selectProvider,
    selectedProviderId: wallet.selectedProviderId,
    signMessage,
    signature,
    signaturePreview: formatSignaturePreview(signature),
    signedMessage,
    status: wallet.status,
    switchChain,
  };
}
