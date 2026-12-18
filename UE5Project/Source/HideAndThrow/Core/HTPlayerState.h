#pragma once

#include "CoreMinimal.h"
#include "GameFramework/PlayerState.h"
#include "HTPlayerState.generated.h"

UCLASS()
class HIDEANDTHROW_API AHTPlayerState : public APlayerState
{
	GENERATED_BODY()

public:
	AHTPlayerState();

	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

	UFUNCTION(BlueprintCallable, Category = "HideAndThrow|Stats")
	void AddElimination();

	UFUNCTION(BlueprintCallable, Category = "HideAndThrow|Stats")
	void AddDeath();

	UFUNCTION(BlueprintCallable, Category = "HideAndThrow|Stats")
	void ResetMatchStats();

	UFUNCTION(BlueprintCallable, Category = "HideAndThrow|Avatar")
	void SetAvatarPresetIndex(int32 NewPresetIndex);

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Stats")
	int32 GetEliminations() const { return Eliminations; }

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Stats")
	int32 GetDeaths() const { return Deaths; }

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Avatar")
	int32 GetAvatarPresetIndex() const { return AvatarPresetIndex; }

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Avatar")
	static FLinearColor GetShirtColorForPreset(int32 PresetIndex);

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Avatar")
	static FLinearColor GetAccentColorForPreset(int32 PresetIndex);

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Avatar")
	static FLinearColor GetSkinColorForPreset(int32 PresetIndex);

	UPROPERTY(Replicated, BlueprintReadOnly, Category = "HideAndThrow|Stats")
	int32 Eliminations = 0;

	UPROPERTY(Replicated, BlueprintReadOnly, Category = "HideAndThrow|Stats")
	int32 Deaths = 0;

	UPROPERTY(ReplicatedUsing = OnRep_AvatarPresetIndex, BlueprintReadOnly, Category = "HideAndThrow|Avatar")
	int32 AvatarPresetIndex = 0;

protected:
	UFUNCTION()
	void OnRep_AvatarPresetIndex();
};
