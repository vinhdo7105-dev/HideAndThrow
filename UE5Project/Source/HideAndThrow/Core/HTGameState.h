#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameStateBase.h"
#include "HTGameState.generated.h"

USTRUCT(BlueprintType)
struct FHTKillFeedEntry
{
	GENERATED_BODY()

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|KillFeed")
	FString KillerName;

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|KillFeed")
	FString VictimName;

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|KillFeed")
	bool bHeadshot = false;

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|KillFeed")
	bool bFullCharge = false;

	UPROPERTY(BlueprintReadOnly, Category = "HideAndThrow|KillFeed")
	float ServerTime = 0.0f;
};

UCLASS()
class HIDEANDTHROW_API AHTGameState : public AGameStateBase
{
	GENERATED_BODY()

public:
	AHTGameState();

	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

	UFUNCTION(BlueprintCallable, Category = "HideAndThrow|Match")
	void AddKillFeedEntry(const FString& KillerName, const FString& VictimName, bool bHeadshot, bool bFullCharge);

	UFUNCTION(BlueprintCallable, Category = "HideAndThrow|Match")
	void ClearMatchEndState();

	UPROPERTY(Replicated, BlueprintReadOnly, Category = "HideAndThrow|Match")
	int32 TargetScore = 10;

	UPROPERTY(Replicated, BlueprintReadOnly, Category = "HideAndThrow|Match")
	bool bMatchEnded = false;

	UPROPERTY(Replicated, BlueprintReadOnly, Category = "HideAndThrow|Match")
	FString WinnerName;

	UPROPERTY(Replicated, BlueprintReadOnly, Category = "HideAndThrow|KillFeed")
	TArray<FHTKillFeedEntry> KillFeed;
};
