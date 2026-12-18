#include "Core/HTGameMode.h"
#include "HideAndThrow.h"
#include "Core/HTGameState.h"
#include "Core/HTPlayerState.h"
#include "Character/HTCharacter.h"
#include "AI/HTAIController.h"
#include "UI/HTHUD.h"
#include "EngineUtils.h"
#include "GameFramework/PlayerStart.h"
#include "TimerManager.h"

AHTGameMode::AHTGameMode()
{
	DefaultPawnClass = AHTCharacter::StaticClass();
	GameStateClass = AHTGameState::StaticClass();
	PlayerStateClass = AHTPlayerState::StaticClass();
	HUDClass = AHTHUD::StaticClass();
}

void AHTGameMode::BeginPlay()
{
	Super::BeginPlay();

	if (AHTGameState* HTGS = GetGameState<AHTGameState>())
	{
		HTGS->TargetScore = TargetScore;
	}

	if (bFillEmptySlotsWithBots)
	{
		FTimerHandle BotInitHandle;
		GetWorldTimerManager().SetTimer(BotInitHandle, this, &AHTGameMode::SyncBotCount, 0.25f, false);
	}
}

void AHTGameMode::PostLogin(APlayerController* NewPlayer)
{
	Super::PostLogin(NewPlayer);

	if (NewPlayer)
	{
		if (AHTPlayerState* PS = NewPlayer->GetPlayerState<AHTPlayerState>())
		{
			const int32 Preset = AllocateUnusedAvatarPreset();
			PS->SetAvatarPresetIndex(Preset);
			if (PS->GetPlayerName().IsEmpty() || PS->GetPlayerName().StartsWith(TEXT("Player")))
			{
				PS->SetPlayerName(FString::Printf(TEXT("Player %d"), Preset + 1));
			}
		}

		if (AHTCharacter* HTChar = Cast<AHTCharacter>(NewPlayer->GetPawn()))
		{
			if (AHTPlayerState* PS = NewPlayer->GetPlayerState<AHTPlayerState>())
			{
				HTChar->ApplyAvatarPreset(PS->GetAvatarPresetIndex());
			}
		}
	}

	if (bFillEmptySlotsWithBots)
	{
		SyncBotCount();
	}
}

void AHTGameMode::Logout(AController* Exiting)
{
	Super::Logout(Exiting);

	if (bFillEmptySlotsWithBots)
	{
		FTimerHandle SyncHandle;
		GetWorldTimerManager().SetTimer(SyncHandle, this, &AHTGameMode::SyncBotCount, 0.2f, false);
	}
}

AActor* AHTGameMode::ChoosePlayerStart_Implementation(AController* Player)
{
	TArray<APlayerStart*> AllStarts;
	for (TActorIterator<APlayerStart> It(GetWorld()); It; ++It)
	{
		AllStarts.Add(*It);
	}

	if (AllStarts.Num() == 0)
	{
		return Super::ChoosePlayerStart_Implementation(Player);
	}

	// Collect active opponent locations to pick the safest corner spawn
	TArray<FVector> ThreatLocations;
	for (TActorIterator<AHTCharacter> It(GetWorld()); It; ++It)
	{
		AHTCharacter* Char = *It;
		if (IsValid(Char) && !Char->IsEliminated() && Char->GetController() != Player)
		{
			ThreatLocations.Add(Char->GetActorLocation());
		}
	}

	if (ThreatLocations.Num() == 0)
	{
		return AllStarts[FMath::RandRange(0, AllStarts.Num() - 1)];
	}

	APlayerStart* BestStart = AllStarts[0];
	float BestMinDistanceSq = -1.0f;

	for (APlayerStart* Start : AllStarts)
	{
		float MinDistSq = TNumericLimits<float>::Max();
		for (const FVector& ThreatLoc : ThreatLocations)
		{
			const float DistSq = FVector::DistSquared(Start->GetActorLocation(), ThreatLoc);
			MinDistSq = FMath::Min(MinDistSq, DistSq);
		}

		if (MinDistSq > BestMinDistanceSq)
		{
			BestMinDistanceSq = MinDistSq;
			BestStart = Start;
		}
	}

	return BestStart;
}

void AHTGameMode::HandleElimination(AController* KillerController, AController* VictimController, bool bHeadshot, bool bFullCharge)
{
	AHTGameState* HTGS = GetGameState<AHTGameState>();
	if (!HTGS || HTGS->bMatchEnded)
	{
		return;
	}

	FString KillerName = TEXT("Arena");
	FString VictimName = TEXT("Player");

	AHTPlayerState* KillerPS = KillerController ? KillerController->GetPlayerState<AHTPlayerState>() : nullptr;
	AHTPlayerState* VictimPS = VictimController ? VictimController->GetPlayerState<AHTPlayerState>() : nullptr;

	if (VictimPS)
	{
		VictimName = VictimPS->GetPlayerName();
		VictimPS->AddDeath();
	}

	if (KillerPS && KillerController != VictimController)
	{
		KillerName = KillerPS->GetPlayerName();
		KillerPS->AddElimination();
	}

	HTGS->AddKillFeedEntry(KillerName, VictimName, bHeadshot, bFullCharge);

	// Check win condition
	if (KillerPS && KillerPS->GetEliminations() >= TargetScore)
	{
		HTGS->bMatchEnded = true;
		HTGS->WinnerName = KillerPS->GetPlayerName();

		// Automatically restart after 6 seconds in Listen Server / FFA loop
		FTimerHandle RestartHandle;
		GetWorldTimerManager().SetTimer(RestartHandle, this, &AHTGameMode::RestartMatch, 6.0f, false);
		return;
	}

	// Schedule victim respawn
	if (VictimController)
	{
		FTimerHandle RespawnHandle;
		FTimerDelegate RespawnDel;
		RespawnDel.BindUObject(this, &AHTGameMode::RespawnController, VictimController);
		GetWorldTimerManager().SetTimer(RespawnHandle, RespawnDel, RespawnDelay, false);
	}
}

void AHTGameMode::RestartMatch()
{
	if (!HasAuthority())
	{
		return;
	}

	if (AHTGameState* HTGS = GetGameState<AHTGameState>())
	{
		HTGS->ClearMatchEndState();
		for (APlayerState* PS : HTGS->PlayerArray)
		{
			if (AHTPlayerState* HTPS = Cast<AHTPlayerState>(PS))
			{
				HTPS->ResetMatchStats();
			}
		}
	}

	for (FConstControllerIterator It = GetWorld()->GetControllerIterator(); It; ++It)
	{
		if (AController* Ctrl = It->Get())
		{
			if (Ctrl->IsPlayerController() || Cast<AHTAIController>(Ctrl) != nullptr)
			{
				RespawnController(Ctrl);
			}
		}
	}
}

void AHTGameMode::SyncBotCount()
{
	if (!HasAuthority() || !GetWorld())
	{
		return;
	}

	ActiveBots.RemoveAll([](const TObjectPtr<AHTAIController>& Bot) { return !IsValid(Bot); });

	const int32 HumanCount = GetNumPlayers();
	const int32 DesiredBots = FMath::Max(0, MaxPlayers - HumanCount);

	while (ActiveBots.Num() < DesiredBots)
	{
		SpawnSingleBot();
	}

	while (ActiveBots.Num() > DesiredBots)
	{
		RemoveSingleBot();
	}
}

void AHTGameMode::SpawnSingleBot()
{
	FActorSpawnParameters SpawnParams;
	SpawnParams.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;

	AHTAIController* BotCtrl = GetWorld()->SpawnActor<AHTAIController>(AHTAIController::StaticClass(), FVector::ZeroVector, FRotator::ZeroRotator, SpawnParams);
	if (!BotCtrl)
	{
		return;
	}

	ActiveBots.Add(BotCtrl);

	if (AHTPlayerState* BotPS = BotCtrl->GetPlayerState<AHTPlayerState>())
	{
		const int32 Preset = AllocateUnusedAvatarPreset();
		BotPS->SetAvatarPresetIndex(Preset);
		BotPS->SetIsABot(true);

		static const TCHAR* BotNames[4] = { TEXT("Bot Coral"), TEXT("Bot Cobalt"), TEXT("Bot Mint"), TEXT("Bot Gold") };
		BotPS->SetPlayerName(BotNames[Preset % 4]);
	}

	RespawnController(BotCtrl);
}

void AHTGameMode::RemoveSingleBot()
{
	if (ActiveBots.Num() == 0)
	{
		return;
	}

	AHTAIController* BotCtrl = ActiveBots.Pop();
	if (IsValid(BotCtrl))
	{
		if (APawn* BotPawn = BotCtrl->GetPawn())
		{
			BotPawn->Destroy();
		}
		BotCtrl->Destroy();
	}
}

void AHTGameMode::RespawnController(AController* ControllerToRespawn)
{
	if (!IsValid(ControllerToRespawn) || !GetWorld())
	{
		return;
	}

	if (APawn* OldPawn = ControllerToRespawn->GetPawn())
	{
		ControllerToRespawn->UnPossess();
		OldPawn->Destroy();
	}

	AActor* StartSpot = ChoosePlayerStart(ControllerToRespawn);
	const FTransform SpawnTransform = StartSpot
		? StartSpot->GetActorTransform()
		: FTransform(FRotator::ZeroRotator, FVector(0.0f, 0.0f, 120.0f));

	FActorSpawnParameters SpawnParams;
	SpawnParams.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AdjustIfPossibleButAlwaysSpawn;

	AHTCharacter* NewChar = GetWorld()->SpawnActor<AHTCharacter>(DefaultPawnClass, SpawnTransform, SpawnParams);
	if (NewChar)
	{
		ControllerToRespawn->Possess(NewChar);
		if (AHTPlayerState* PS = ControllerToRespawn->GetPlayerState<AHTPlayerState>())
		{
			NewChar->ApplyAvatarPreset(PS->GetAvatarPresetIndex());
		}
	}
}

int32 AHTGameMode::AllocateUnusedAvatarPreset() const
{
	TSet<int32> UsedPresets;
	if (const AHTGameState* HTGS = GetGameState<AHTGameState>())
	{
		for (const APlayerState* PS : HTGS->PlayerArray)
		{
			if (const AHTPlayerState* HTPS = Cast<AHTPlayerState>(PS))
			{
				UsedPresets.Add(HTPS->GetAvatarPresetIndex());
			}
		}
	}

	for (int32 i = 0; i < 4; ++i)
	{
		if (!UsedPresets.Contains(i))
		{
			return i;
		}
	}
	return FMath::RandRange(0, 3);
}
