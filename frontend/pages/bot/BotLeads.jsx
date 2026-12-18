import React from 'react';
import { useParams } from 'react-router-dom';
import { usePlatform } from '../../context/PlatformContext';
import { LeadCapturesPage } from '../leads/LeadCapturesPage';

export const BotLeads = () => {
  const { botId } = useParams();
  const { bots } = usePlatform();
  const currentBot = bots.find((b) => b.id === botId || b.slug === botId) || bots[0];
  const resolvedBotId = currentBot?.id || botId;

  return (
    <LeadCapturesPage
      scopedBotId={resolvedBotId}
      scopedBotName={currentBot?.name || 'Assistant'}
    />
  );
};
