#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "HTRockPickup.generated.h"

class USphereComponent;
class UStaticMeshComponent;

UCLASS()
class HIDEANDTHROW_API AHTRockPickup : public AActor
{
	GENERATED_BODY()

public:
	AHTRockPickup();

	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Pickup")
	bool IsAvailable() const { return bIsAvailable; }

	UFUNCTION(BlueprintCallable, Category = "HideAndThrow|Pickup")
	bool TryCollectByCharacter(class AHTCharacter* Character);

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "HideAndThrow|Pickup")
	int32 RocksGranted = 2;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "HideAndThrow|Pickup")
	bool bIsCenterPile = false;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "HideAndThrow|Pickup")
	float RespawnDuration = 5.0f;

protected:
	UFUNCTION()
	void OnPickupOverlap(UPrimitiveComponent* OverlappedComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult);

	UFUNCTION()
	void OnRep_IsAvailable();

	void RefreshVisualState();
	void RespawnPile();

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Components")
	TObjectPtr<USphereComponent> PickupTrigger;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Components")
	TObjectPtr<UStaticMeshComponent> RockVisualA;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Components")
	TObjectPtr<UStaticMeshComponent> RockVisualB;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Components")
	TObjectPtr<UStaticMeshComponent> RockVisualC;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Components")
	TObjectPtr<UStaticMeshComponent> GroundRingMesh;

	UPROPERTY(ReplicatedUsing = OnRep_IsAvailable)
	bool bIsAvailable = true;

	float BobTime = 0.0f;
};
