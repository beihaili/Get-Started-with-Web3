import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { discoverWalletProviders } from './walletProviders';
import {
  formatChainLabel,
  getWalletErrorKey,
  normalizeChainId,
  shortenAddress,
} from './walletLabUtils';

export const WALLET_STATUS_IDLE = 'idle';
export const WALLET_STATUS_DISCOVERING = 'discovering';
export const WALLET_STATUS_CONNECTING = 'connecting';
export const WALLET_STATUS_CONNECTED = 'connected';

function getProviderDisplayName(providerRecord) {
  return providerRecord?.info?.name || 'Injected wallet';
}

/**
 * 共享注入式钱包会话深模块（EIP-6963 发现、Provider 选择、账户/网络变更监听与连接生命周期）
 * 供 WalletLab 与 SiweLab 统一复用，不持久化地址或创建登录会话。
 */
export function useInjectedWallet({
  lang = 'en',
  preserveStatuses = [WALLET_STATUS_CONNECTED],
  onReset,
  onConnected,
  onChainChanged,
} = {}) {
  const [providers, setProviders] = useState([]);
  const [selectedProviderId, setSelectedProviderId] = useState('');
  const [status, setStatus] = useState(WALLET_STATUS_IDLE);
  const [account, setAccount] = useState('');
  const [chainId, setChainId] = useState('');
  const [errorKey, setErrorKey] = useState('');

  const callbacksRef = useRef({ preserveStatuses, onReset, onConnected, onChainChanged });
  useEffect(() => {
    callbacksRef.current = { preserveStatuses, onReset, onConnected, onChainChanged };
  }, [preserveStatuses, onReset, onConnected, onChainChanged]);

  const selectedProvider = useMemo(
    () => providers.find((provider) => provider.id === selectedProviderId) || providers[0] || null,
    [providers, selectedProviderId]
  );

  const connected = Boolean(account && selectedProvider);

  const refreshProviders = useCallback(async () => {
    setErrorKey('');
    setStatus((currentStatus) =>
      callbacksRef.current.preserveStatuses.includes(currentStatus)
        ? currentStatus
        : WALLET_STATUS_DISCOVERING
    );

    const discoveredProviders = await discoverWalletProviders();

    setProviders(discoveredProviders);
    setSelectedProviderId((currentProviderId) => {
      if (discoveredProviders.some((provider) => provider.id === currentProviderId)) {
        return currentProviderId;
      }
      return discoveredProviders[0]?.id || '';
    });

    if (discoveredProviders.length === 0) {
      setErrorKey('errorNoWallet');
    }

    setStatus((currentStatus) =>
      currentStatus === WALLET_STATUS_DISCOVERING ? WALLET_STATUS_IDLE : currentStatus
    );
  }, []);

  useEffect(() => {
    const discoveryTimer = setTimeout(() => {
      refreshProviders();
    }, 0);

    return () => clearTimeout(discoveryTimer);
  }, [refreshProviders]);

  useEffect(() => {
    const provider = selectedProvider?.provider;
    if (!provider?.on) {
      return undefined;
    }

    const handleAccountsChanged = (accounts = []) => {
      const nextAccount = Array.isArray(accounts) ? accounts[0] || '' : '';
      setAccount(nextAccount);
      callbacksRef.current.onReset?.();
      setStatus(nextAccount ? WALLET_STATUS_CONNECTED : WALLET_STATUS_IDLE);
    };

    const handleChainChanged = (nextChainId) => {
      const normalized = normalizeChainId(nextChainId);
      setChainId(normalized);
      callbacksRef.current.onChainChanged?.(normalized);
    };

    provider.on('accountsChanged', handleAccountsChanged);
    provider.on('chainChanged', handleChainChanged);

    return () => {
      provider.removeListener?.('accountsChanged', handleAccountsChanged);
      provider.removeListener?.('chainChanged', handleChainChanged);
    };
  }, [selectedProvider]);

  const selectProvider = useCallback(
    (providerId) => {
      if (!providers.some((provider) => provider.id === providerId)) {
        return;
      }

      setSelectedProviderId(providerId);
      setAccount('');
      setChainId('');
      callbacksRef.current.onReset?.();
      setStatus(WALLET_STATUS_IDLE);
      setErrorKey('');
    },
    [providers]
  );

  const connect = useCallback(async () => {
    if (!selectedProvider?.provider?.request) {
      setErrorKey('errorProviderUnavailable');
      return;
    }

    setStatus(WALLET_STATUS_CONNECTING);
    setErrorKey('');
    callbacksRef.current.onReset?.();

    try {
      const accounts = await selectedProvider.provider.request({ method: 'eth_requestAccounts' });
      const nextAccount = Array.isArray(accounts) ? accounts[0] || '' : '';

      if (!nextAccount) {
        setErrorKey('errorNoAccount');
        setStatus(WALLET_STATUS_IDLE);
        return;
      }

      const nextChainId = await selectedProvider.provider.request({ method: 'eth_chainId' });
      const normalizedChainId = normalizeChainId(nextChainId);

      setAccount(nextAccount);
      setChainId(normalizedChainId);
      callbacksRef.current.onConnected?.({ account: nextAccount, chainId: normalizedChainId });
      setStatus(WALLET_STATUS_CONNECTED);
    } catch (error) {
      setErrorKey(getWalletErrorKey(error));
      setStatus(WALLET_STATUS_IDLE);
    }
  }, [selectedProvider]);

  const disconnect = useCallback(() => {
    setAccount('');
    setChainId('');
    callbacksRef.current.onReset?.();
    setErrorKey('');
    setStatus(WALLET_STATUS_IDLE);
  }, []);

  return {
    account,
    accountPreview: shortenAddress(account),
    activeChainLabel: formatChainLabel(chainId, lang),
    activeProviderName: getProviderDisplayName(selectedProvider),
    chainId,
    setChainId,
    connect,
    connected,
    disconnect,
    errorKey,
    setErrorKey,
    providers,
    refreshProviders,
    selectProvider,
    selectedProvider,
    selectedProviderId: selectedProvider?.id || '',
    status,
    setStatus,
  };
}
