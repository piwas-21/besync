import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { chatApi } from '../../api/chat';
import type { useDiscoverDeck } from './useDiscoverDeck';

type DeckMatch = ReturnType<typeof useDiscoverDeck>['match'];

/** "Say hi": open the chat the match made (it is created once, so this is safe to repeat). */
export function useSayHi(match: DeckMatch, dismissMatch: () => void) {
  const navigation = useNavigation<any>();
  const [openingChat, setOpeningChat] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const sayHi = useCallback(async () => {
    if (!match || openingChat) return;
    setOpeningChat(true);
    let conversationId: string | null = null;
    try {
      if (match.matchId) conversationId = (await chatApi.createConversation(match.matchId)).conversationId;
    } catch {
      // Falls back to the chat list below.
    }
    if (!mounted.current) return;
    setOpeningChat(false);
    dismissMatch();
    if (conversationId) {
      navigation.navigate('ChatThread', {
        conversationId,
        otherUserId: match.userId,
        otherUserName: match.name,
        otherUserPhotoUrl: match.photoUrl,
      });
    } else {
      navigation.navigate('Main', { screen: 'Chat' });
    }
  }, [match, openingChat, dismissMatch, navigation]);

  return { sayHi, openingChat };
}
