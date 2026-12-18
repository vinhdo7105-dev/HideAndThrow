#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "HTGameMode.generated.h"

class AHTAIController;

UCLASS(Config = Game)
class HIDEANDTHROW_API AHTGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	AHTGameMode();

	virtual void BeginPlay() override;
	virtual void PostLogin(APlayerController* NewPlayer) override;
	virtual void Logout(AController* Exiting) override;
	virtual AActor* ChoosePlayerStart_Implementation(AController* Player) override;

	UFUNCTION(BlueprintCallable, Category = "HideAndThrow|Match")
	void HandleElimination(AController* KillerController, AController* VictimController, bool bHeadshot, bool bFullCharge);

	UFUNCTION(BlueprintCallable, Category = "HideAndThrow|Match")
	void RestartMatch();

	UPROPERTY(EditDefaultsOnly, Config, BlueprintReadOnly, Category = "HideAndThrow|Match")
	int32 MaxPlayers = 4;

	UPROPERTY(EditDefaultsOnly, Config, BlueprintReadOnly, Category = "HideAndThrow|Match")
	int32 TargetScore = 10;

	UPROPERTY(EditDefaultsOnly, Config, BlueprintReadOnly, Category = "HideAndThrow|Match")
	float RespawnDelay = 3.0f;

	UPROPERTY(EditDefaultsOnly, Config, BlueprintReadOnly, Category = "HideAndThrow|Match")
	bool bFillEmptySlotsWithBots = true;

protected:
	void SyncBotCount();
	void SpawnSingleBot();
	void RemoveSingleBot();
	void RespawnController(AController* ControllerToRespawn);
	int32 AllocateUnusedAvatarPreset() const;

	UPROPERTY()
	TArray<TObjectPtr<AHTAIController>> ActiveBots;
};
