#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "HTRockProjectile.generated.h"

class USphereComponent;
class UStaticMeshComponent;
class UProjectileMovementComponent;

UCLASS()
class HIDEANDTHROW_API AHTRockProjectile : public AActor
{
	GENERATED_BODY()

public:
	AHTRockProjectile();

	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	UFUNCTION(BlueprintCallable, Category = "HideAndThrow|Combat")
	void InitializeThrow(AController* InInstigatorController, const FVector& LaunchVelocity, float ChargeAlpha);

protected:
	UFUNCTION()
	void OnRockHit(UPrimitiveComponent* HitComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, FVector NormalImpulse, const FHitResult& Hit);

	UFUNCTION()
	void OnRockBounce(const FHitResult& ImpactResult, const FVector& ImpactVelocity);

	UFUNCTION(NetMulticast, Unreliable)
	void Multicast_SpawnImpactFeedback(FVector ImpactLocation, FVector ImpactNormal, bool bHitCharacter, bool bHeadshot);

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Components")
	TObjectPtr<USphereComponent> CollisionSphere;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Components")
	TObjectPtr<UStaticMeshComponent> RockMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Components")
	TObjectPtr<UProjectileMovementComponent> ProjectileMovement;

	UPROPERTY()
	TObjectPtr<AController> ThrowerController;

	UPROPERTY(EditDefaultsOnly, Category = "HideAndThrow|Combat")
	int32 MaxBounces = 1;

	int32 BounceCount = 0;
	float ThrowChargeAlpha = 0.0f;
	bool bHasDealtDamage = false;
	FRotator SpinRate;
};
