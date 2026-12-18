#include "Core/HTGameState.h"
#include "HideAndThrow.h"
#include "Net/UnrealNetwork.h"

AHTGameState::AHTGameState()
{
	TargetScore = HTConstants::TargetScore;
}

void AHTGameState::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
	Super::GetLifetimeReplicatedProps(OutLifetimeProps);

	DOREPLIFETIME(AHTGameState, TargetScore);
	DOREPLIFETIME(AHTGameState, bMatchEnded);
	DOREPLIFETIME(AHTGameState, WinnerName);
	DOREPLIFETIME(AHTGameState, KillFeed);
}

void AHTGameState::AddKillFeedEntry(const FString& KillerName, const FString& VictimName, bool bHeadshot, bool bFullCharge)
{
	if (!HasAuthority())
	{
		return;
	}

	FHTKillFeedEntry Entry;
	Entry.KillerName = KillerName;
	Entry.VictimName = VictimName;
	Entry.bHeadshot = bHeadshot;
	Entry.bFullCharge = bFullCharge;
	Entry.ServerTime = GetServerWorldTimeSeconds();

	KillFeed.Insert(Entry, 0);
	constexpr int32 MaxFeedEntries = 5;
	if (KillFeed.Num() > MaxFeedEntries)
	{
		KillFeed.SetNum(MaxFeedEntries);
	}
}

void AHTGameState::ClearMatchEndState()
{
	if (!HasAuthority())
	{
		return;
	}

	bMatchEnded = false;
	WinnerName.Empty();
	KillFeed.Empty();
}
