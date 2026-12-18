#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "HTCharacter.generated.h"

class USpringArmComponent;
class UCameraComponent;
class USphereComponent;
class UStaticMeshComponent;
class UMaterialInstanceDynamic;
class AHTRockProjectile;

UCLASS()
class HIDEANDTHROW_API AHTCharacter : public ACharacter
{
	GENERATED_BODY()

public:
	AHTCharacter();

	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;
	virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;
	virtual void Landed(const FHitResult& Hit) override;
	virtual void OnJumped_Implementation() override;
	virtual void PossessedBy(AController* NewController) override;
	virtual void OnRep_PlayerState() override;

	UFUNCTION(BlueprintCallable, Category = "HideAndThrow|Avatar")
	void ApplyAvatarPreset(int32 PresetIndex);

	UFUNCTION(BlueprintCallable, Category = "HideAndThrow|Combat")
	bool TryAddRocks(int32 Count);

	UFUNCTION(BlueprintCallable, Category = "HideAndThrow|Combat")
	void ReceiveRockDamage(int32 DamageAmount, AController* InstigatorController, const FVector& ImpactDirection, bool bHeadshot, bool bFullCharge);

	// AI & Gameplay API
	UFUNCTION(BlueprintCallable, Category = "HideAndThrow|Combat")
	void ExecuteBotThrow(const FVector& TargetDirection, float ChargeAlpha);

	UFUNCTION(BlueprintCallable, Category = "HideAndThrow|Movement")
	void SetPeekInput(float NewPeekAxis);

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Combat")
	FVector GetThrowMuzzleLocation() const;

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Combat")
	float GetThrowSpeedForCharge(float ChargeAlpha) const;

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Stats")
	int32 GetHealth() const { return Health; }

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Stats")
	int32 GetMaxHealth() const { return MaxHealth; }

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Combat")
	int32 GetCurrentRocks() const { return CurrentRocks; }

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Combat")
	int32 GetMaxRocks() const { return MaxRocks; }

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Combat")
	bool IsChargingThrow() const { return bIsChargingThrow; }

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Combat")
	float GetThrowChargeAlpha() const { return ThrowChargeAlpha; }

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Combat")
	float GetThrowReleasePulse() const { return ThrowReleasePulse; }

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Movement")
	float GetSmoothedPeekAlpha() const { return SmoothedPeekAlpha; }

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Procedural")
	float GetSquashStretchZ() const { return SquashStretchZ; }

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Stats")
	bool IsEliminated() const { return bIsEliminated; }

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Stats")
	bool IsSpawnProtected() const { return SpawnProtectionRemaining > 0.0f; }

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|Combat")
	bool IsAimingAtEnemy() const { return bArcHitsEnemy; }

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|HUD")
	float GetRecentHitMarkerAlpha() const { return HitMarkerTimer > 0.0f ? FMath::Clamp(HitMarkerTimer / 0.25f, 0.0f, 1.0f) : 0.0f; }

	UFUNCTION(BlueprintPure, Category = "HideAndThrow|HUD")
	bool WasRecentHitHeadshot() const { return bLastHitMarkerHeadshot; }

	UFUNCTION(Client, Unreliable)
	void Client_NotifyHitConfirmed(bool bHeadshot, bool bEliminatedTarget);

protected:
	// Input handlers
	void MoveForward(float Value);
	void MoveRight(float Value);
	void HandlePeekAxis(float Value);
	void ToggleCrouch();
	void StartCrouchHold();
	void StopCrouchHold();
	void SwapCameraShoulder();
	void StartChargeThrow();
	void ReleaseChargeThrow();
	void CancelChargeThrow();
	void TryInteractPickup();
	void RequestRestartMatch();

	// Networking RPCs
	UFUNCTION(Server, Unreliable)
	void Server_SetPeekInput(float NewPeekAxis);

	UFUNCTION(Server, Reliable)
	void Server_SetChargingState(bool bNewCharging);

	UFUNCTION(Server, Reliable)
	void Server_ThrowRock(FVector_NetQuantize LaunchOrigin, FVector_NetQuantizeNormal LaunchDirection, float ChargeAlpha);

	UFUNCTION(Server, Reliable)
	void Server_RequestRestartMatch();

	UFUNCTION(NetMulticast, Unreliable)
	void Multicast_PlayThrowImpulse();

	UFUNCTION(NetMulticast, Unreliable)
	void Multicast_OnHitFeedback(bool bHeadshot, bool bFatal);

	// Procedural Mii-like avatar & 60 FPS snappy animation update
	void BuildProceduralAvatarComponents();
	void UpdateCameraRig(float DeltaSeconds);
	void UpdateProceduralAnimation(float DeltaSeconds);
	void UpdateTrajectoryPreview();
	FVector ComputeAimThrowDirection(FVector& OutMuzzleOrigin) const;
	void SpawnRockOnServer(const FVector& LaunchOrigin, const FVector& LaunchDirection, float ChargeAlpha);

	UFUNCTION()
	void OnRep_IsEliminated();

	// Camera
	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Camera")
	TObjectPtr<USpringArmComponent> CameraBoom;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Camera")
	TObjectPtr<UCameraComponent> FollowCamera;

	// Dedicated Headshot Collider
	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Combat")
	TObjectPtr<USphereComponent> HeadHitbox;

	// Built-in Mii-like Modular Stylized Avatar Rig (playable immediately before importing external SkeletalMeshes)
	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Avatar")
	TObjectPtr<USceneComponent> AvatarRoot;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Avatar")
	TObjectPtr<USceneComponent> PelvisPivot;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Avatar")
	TObjectPtr<UStaticMeshComponent> TorsoMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Avatar")
	TObjectPtr<UStaticMeshComponent> ShortsMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Avatar")
	TObjectPtr<USceneComponent> HeadPivot;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Avatar")
	TObjectPtr<UStaticMeshComponent> HeadMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Avatar")
	TObjectPtr<UStaticMeshComponent> HatMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Avatar")
	TObjectPtr<UStaticMeshComponent> EyeLeftMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Avatar")
	TObjectPtr<UStaticMeshComponent> EyeRightMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Avatar")
	TObjectPtr<USceneComponent> LeftArmPivot;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Avatar")
	TObjectPtr<UStaticMeshComponent> LeftArmMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Avatar")
	TObjectPtr<USceneComponent> RightArmPivot;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Avatar")
	TObjectPtr<UStaticMeshComponent> RightArmMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Avatar")
	TObjectPtr<UStaticMeshComponent> HeldRockMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Avatar")
	TObjectPtr<USceneComponent> LeftLegPivot;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Avatar")
	TObjectPtr<UStaticMeshComponent> LeftLegMesh;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Avatar")
	TObjectPtr<USceneComponent> RightLegPivot;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Avatar")
	TObjectPtr<UStaticMeshComponent> RightLegMesh;

	UPROPERTY(EditDefaultsOnly, Category = "Combat")
	TSubclassOf<AHTRockProjectile> RockProjectileClass;

	// Replicated Gameplay State
	UPROPERTY(Replicated, BlueprintReadOnly, Category = "Stats")
	int32 Health = 3;

	UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Stats")
	int32 MaxHealth = 3;

	UPROPERTY(Replicated, BlueprintReadOnly, Category = "Combat")
	int32 CurrentRocks = 1;

	UPROPERTY(EditDefaultsOnly, BlueprintReadOnly, Category = "Combat")
	int32 MaxRocks = 3;

	UPROPERTY(Replicated, BlueprintReadOnly, Category = "Combat")
	bool bIsChargingThrow = false;

	UPROPERTY(Replicated, BlueprintReadOnly, Category = "Movement")
	float ReplicatedPeekInput = 0.0f;

	UPROPERTY(ReplicatedUsing = OnRep_IsEliminated, BlueprintReadOnly, Category = "Stats")
	bool bIsEliminated = false;

	UPROPERTY(Replicated, BlueprintReadOnly, Category = "Stats")
	float SpawnProtectionRemaining = 1.2f;

	// Local & Procedural Anim State
	float ThrowChargeAlpha = 0.0f;
	float ThrowReleasePulse = 0.0f;
	float ThrowCooldownRemaining = 0.0f;
	float SmoothedPeekAlpha = 0.0f;
	float CameraShoulderSign = 1.0f;
	float CurrentShoulderSign = 1.0f;
	float GaitPhase = 0.0f;
	float SquashStretchZ = 1.0f;
	float SquashVelocity = 0.0f;
	float HitFlashTimer = 0.0f;
	float HitMarkerTimer = 0.0f;
	bool bLastHitMarkerHeadshot = false;
	bool bArcHitsEnemy = false;
	FVector PreviousHorizontalVel = FVector::ZeroVector;
	FRotator SmoothedMoveLean = FRotator::ZeroRotator;

	UPROPERTY(Transient)
	TObjectPtr<UMaterialInstanceDynamic> ShirtMID;

	UPROPERTY(Transient)
	TObjectPtr<UMaterialInstanceDynamic> AccentMID;

	UPROPERTY(Transient)
	TObjectPtr<UMaterialInstanceDynamic> SkinMID;

	UPROPERTY(Transient)
	TObjectPtr<UMaterialInstanceDynamic> ShortsMID;

	UPROPERTY(Transient)
	TObjectPtr<UMaterialInstanceDynamic> DarkMID;
};
