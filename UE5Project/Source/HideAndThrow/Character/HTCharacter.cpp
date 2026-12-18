#include "Character/HTCharacter.h"
#include "HideAndThrow.h"
#include "Core/HTGameMode.h"
#include "Core/HTPlayerState.h"
#include "Combat/HTRockProjectile.h"
#include "World/HTRockPickup.h"
#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/SphereComponent.h"
#include "Components/StaticMeshComponent.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/SpringArmComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Net/UnrealNetwork.h"
#include "UObject/ConstructorHelpers.h"
#include "DrawDebugHelpers.h"
#include "EngineUtils.h"

AHTCharacter::AHTCharacter()
{
	PrimaryActorTick.bCanEverTick = true;
	bReplicates = true;

	Health = HTConstants::MaxHealth;
	MaxHealth = HTConstants::MaxHealth;
	CurrentRocks = HTConstants::StartingRocks;
	MaxRocks = HTConstants::MaxRocks;
	SpawnProtectionRemaining = HTConstants::SpawnProtectionSec;
	RockProjectileClass = AHTRockProjectile::StaticClass();

	// Snappy CS-solo & just volleyball movement tuning
	GetCapsuleComponent()->InitCapsuleSize(36.0f, 82.5f);
	bUseControllerRotationPitch = false;
	bUseControllerRotationYaw = true;
	bUseControllerRotationRoll = false;

	UCharacterMovementComponent* MoveComp = GetCharacterMovement();
	MoveComp->bOrientRotationToMovement = false;
	MoveComp->MaxWalkSpeed = HTConstants::WalkSpeedCm;
	MoveComp->MaxWalkSpeedCrouched = HTConstants::CrouchSpeedCm;
	MoveComp->JumpZVelocity = HTConstants::JumpVelocityCm;
	MoveComp->AirControl = 0.55f;
	MoveComp->BrakingDecelerationWalking = 2800.0f;
	MoveComp->GroundFriction = 10.0f;
	MoveComp->MaxAcceleration = 3400.0f;
	MoveComp->NavAgentProps.bCanCrouch = true;
	MoveComp->SetCrouchedHalfHeight(50.0f);

	// TPS Over-the-Shoulder Camera Rig
	CameraBoom = CreateDefaultSubobject<USpringArmComponent>(TEXT("CameraBoom"));
	CameraBoom->SetupAttachment(RootComponent);
	CameraBoom->TargetArmLength = 355.0f;
	CameraBoom->SocketOffset = FVector(0.0f, 62.0f, 75.0f);
	CameraBoom->bUsePawnControlRotation = true;
	CameraBoom->bEnableCameraLag = true;
	CameraBoom->CameraLagSpeed = 16.0f;
	CameraBoom->ProbeSize = 14.0f;

	FollowCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("FollowCamera"));
	FollowCamera->SetupAttachment(CameraBoom, USpringArmComponent::SocketName);
	FollowCamera->bUsePawnControlRotation = false;
	FollowCamera->FieldOfView = 72.0f;

	BuildProceduralAvatarComponents();
}

void AHTCharacter::BuildProceduralAvatarComponents()
{
	static ConstructorHelpers::FObjectFinder<UStaticMesh> SphereAsset(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	static ConstructorHelpers::FObjectFinder<UStaticMesh> CylinderAsset(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	static ConstructorHelpers::FObjectFinder<UStaticMesh> CubeAsset(TEXT("/Engine/BasicShapes/Cube.Cube"));

	AvatarRoot = CreateDefaultSubobject<USceneComponent>(TEXT("AvatarRoot"));
	AvatarRoot->SetupAttachment(RootComponent);
	AvatarRoot->SetRelativeLocation(FVector(0.0f, 0.0f, -82.5f));

	PelvisPivot = CreateDefaultSubobject<USceneComponent>(TEXT("PelvisPivot"));
	PelvisPivot->SetupAttachment(AvatarRoot);
	PelvisPivot->SetRelativeLocation(FVector(0.0f, 0.0f, 52.0f));

	// Stylized Torso & Shorts
	ShortsMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("ShortsMesh"));
	ShortsMesh->SetupAttachment(PelvisPivot);
	ShortsMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 6.0f));
	ShortsMesh->SetRelativeScale3D(FVector(0.40f, 0.48f, 0.24f));
	ShortsMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	if (CylinderAsset.Succeeded()) { ShortsMesh->SetStaticMesh(CylinderAsset.Object); }

	TorsoMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("TorsoMesh"));
	TorsoMesh->SetupAttachment(PelvisPivot);
	TorsoMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 36.0f));
	TorsoMesh->SetRelativeScale3D(FVector(0.44f, 0.54f, 0.50f));
	TorsoMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	if (SphereAsset.Succeeded()) { TorsoMesh->SetStaticMesh(SphereAsset.Object); }

	// Mii-like Rounded Head + Eyes + Stylized Hat/Headband
	HeadPivot = CreateDefaultSubobject<USceneComponent>(TEXT("HeadPivot"));
	HeadPivot->SetupAttachment(PelvisPivot);
	HeadPivot->SetRelativeLocation(FVector(0.0f, 0.0f, 76.0f));

	HeadMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("HeadMesh"));
	HeadMesh->SetupAttachment(HeadPivot);
	HeadMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 12.0f));
	HeadMesh->SetRelativeScale3D(FVector(0.46f, 0.46f, 0.48f));
	HeadMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	if (SphereAsset.Succeeded()) { HeadMesh->SetStaticMesh(SphereAsset.Object); }

	HatMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("HatMesh"));
	HatMesh->SetupAttachment(HeadPivot);
	HatMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 24.0f));
	HatMesh->SetRelativeScale3D(FVector(0.50f, 0.50f, 0.14f));
	HatMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	if (CylinderAsset.Succeeded()) { HatMesh->SetStaticMesh(CylinderAsset.Object); }

	EyeLeftMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("EyeLeftMesh"));
	EyeLeftMesh->SetupAttachment(HeadPivot);
	EyeLeftMesh->SetRelativeLocation(FVector(20.0f, -9.0f, 14.0f));
	EyeLeftMesh->SetRelativeScale3D(FVector(0.06f, 0.06f, 0.10f));
	EyeLeftMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	if (SphereAsset.Succeeded()) { EyeLeftMesh->SetStaticMesh(SphereAsset.Object); }

	EyeRightMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("EyeRightMesh"));
	EyeRightMesh->SetupAttachment(HeadPivot);
	EyeRightMesh->SetRelativeLocation(FVector(20.0f, 9.0f, 14.0f));
	EyeRightMesh->SetRelativeScale3D(FVector(0.06f, 0.06f, 0.10f));
	EyeRightMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	if (SphereAsset.Succeeded()) { EyeRightMesh->SetStaticMesh(SphereAsset.Object); }

	// Headshot Hitbox attached to HeadPivot so it moves with Crouch and Q/E Peek!
	HeadHitbox = CreateDefaultSubobject<USphereComponent>(TEXT("HeadHitbox"));
	HeadHitbox->SetupAttachment(HeadPivot);
	HeadHitbox->SetRelativeLocation(FVector(0.0f, 0.0f, 12.0f));
	HeadHitbox->InitSphereRadius(27.0f);
	HeadHitbox->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
	HeadHitbox->SetCollisionResponseToAllChannels(ECR_Ignore);
	HeadHitbox->SetCollisionResponseToChannel(ECC_WorldDynamic, ECR_Block);
	HeadHitbox->SetCollisionResponseToChannel(ECC_GameTraceChannel1, ECR_Block);
	HeadHitbox->ComponentTags.Add(TEXT("HeadHitbox"));

	// Stylized Arms & Held Rock
	LeftArmPivot = CreateDefaultSubobject<USceneComponent>(TEXT("LeftArmPivot"));
	LeftArmPivot->SetupAttachment(PelvisPivot);
	LeftArmPivot->SetRelativeLocation(FVector(0.0f, -31.0f, 52.0f));

	LeftArmMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("LeftArmMesh"));
	LeftArmMesh->SetupAttachment(LeftArmPivot);
	LeftArmMesh->SetRelativeLocation(FVector(0.0f, 0.0f, -18.0f));
	LeftArmMesh->SetRelativeScale3D(FVector(0.16f, 0.16f, 0.36f));
	LeftArmMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	if (CylinderAsset.Succeeded()) { LeftArmMesh->SetStaticMesh(CylinderAsset.Object); }

	RightArmPivot = CreateDefaultSubobject<USceneComponent>(TEXT("RightArmPivot"));
	RightArmPivot->SetupAttachment(PelvisPivot);
	RightArmPivot->SetRelativeLocation(FVector(0.0f, 31.0f, 52.0f));

	RightArmMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("RightArmMesh"));
	RightArmMesh->SetupAttachment(RightArmPivot);
	RightArmMesh->SetRelativeLocation(FVector(0.0f, 0.0f, -18.0f));
	RightArmMesh->SetRelativeScale3D(FVector(0.16f, 0.16f, 0.36f));
	RightArmMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	if (CylinderAsset.Succeeded()) { RightArmMesh->SetStaticMesh(CylinderAsset.Object); }

	HeldRockMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("HeldRockMesh"));
	HeldRockMesh->SetupAttachment(RightArmPivot);
	HeldRockMesh->SetRelativeLocation(FVector(8.0f, 0.0f, -38.0f));
	HeldRockMesh->SetRelativeScale3D(FVector(0.22f, 0.20f, 0.18f));
	HeldRockMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	if (SphereAsset.Succeeded()) { HeldRockMesh->SetStaticMesh(SphereAsset.Object); }

	// Stylized Legs
	LeftLegPivot = CreateDefaultSubobject<USceneComponent>(TEXT("LeftLegPivot"));
	LeftLegPivot->SetupAttachment(AvatarRoot);
	LeftLegPivot->SetRelativeLocation(FVector(0.0f, -13.0f, 48.0f));

	LeftLegMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("LeftLegMesh"));
	LeftLegMesh->SetupAttachment(LeftLegPivot);
	LeftLegMesh->SetRelativeLocation(FVector(0.0f, 0.0f, -24.0f));
	LeftLegMesh->SetRelativeScale3D(FVector(0.18f, 0.18f, 0.44f));
	LeftLegMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	if (CylinderAsset.Succeeded()) { LeftLegMesh->SetStaticMesh(CylinderAsset.Object); }

	RightLegPivot = CreateDefaultSubobject<USceneComponent>(TEXT("RightLegPivot"));
	RightLegPivot->SetupAttachment(AvatarRoot);
	RightLegPivot->SetRelativeLocation(FVector(0.0f, 13.0f, 48.0f));

	RightLegMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("RightLegMesh"));
	RightLegMesh->SetupAttachment(RightLegPivot);
	RightLegMesh->SetRelativeLocation(FVector(0.0f, 0.0f, -24.0f));
	RightLegMesh->SetRelativeScale3D(FVector(0.18f, 0.18f, 0.44f));
	RightLegMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	if (CylinderAsset.Succeeded()) { RightLegMesh->SetStaticMesh(CylinderAsset.Object); }
}

void AHTCharacter::BeginPlay()
{
	Super::BeginPlay();

	if (const AHTPlayerState* PS = GetPlayerState<AHTPlayerState>())
	{
		ApplyAvatarPreset(PS->GetAvatarPresetIndex());
	}
	else
	{
		ApplyAvatarPreset(0);
	}
}

void AHTCharacter::PossessedBy(AController* NewController)
{
	Super::PossessedBy(NewController);
	if (const AHTPlayerState* PS = GetPlayerState<AHTPlayerState>())
	{
		ApplyAvatarPreset(PS->GetAvatarPresetIndex());
	}
}

void AHTCharacter::OnRep_PlayerState()
{
	Super::OnRep_PlayerState();
	if (const AHTPlayerState* PS = GetPlayerState<AHTPlayerState>())
	{
		ApplyAvatarPreset(PS->GetAvatarPresetIndex());
	}
}

void AHTCharacter::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
	Super::GetLifetimeReplicatedProps(OutLifetimeProps);

	DOREPLIFETIME(AHTCharacter, Health);
	DOREPLIFETIME(AHTCharacter, CurrentRocks);
	DOREPLIFETIME(AHTCharacter, bIsChargingThrow);
	DOREPLIFETIME(AHTCharacter, ReplicatedPeekInput);
	DOREPLIFETIME(AHTCharacter, bIsEliminated);
	DOREPLIFETIME(AHTCharacter, SpawnProtectionRemaining);
}

void AHTCharacter::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);

	if (SpawnProtectionRemaining > 0.0f)
	{
		SpawnProtectionRemaining = FMath::Max(0.0f, SpawnProtectionRemaining - DeltaSeconds);
	}

	if (ThrowCooldownRemaining > 0.0f)
	{
		ThrowCooldownRemaining = FMath::Max(0.0f, ThrowCooldownRemaining - DeltaSeconds);
	}

	if (HitMarkerTimer > 0.0f)
	{
		HitMarkerTimer = FMath::Max(0.0f, HitMarkerTimer - DeltaSeconds);
	}

	if (HitFlashTimer > 0.0f)
	{
		HitFlashTimer = FMath::Max(0.0f, HitFlashTimer - DeltaSeconds);
	}

	// Update throw charge progression
	if (bIsChargingThrow && !bIsEliminated)
	{
		ThrowChargeAlpha = FMath::Clamp(ThrowChargeAlpha + DeltaSeconds / HTConstants::MaxChargeTimeSec, 0.0f, 1.0f);
		GetCharacterMovement()->MaxWalkSpeed = HTConstants::WalkSpeedCm * HTConstants::ChargeMoveMultiplier;
	}
	else
	{
		ThrowChargeAlpha = FMath::FInterpTo(ThrowChargeAlpha, 0.0f, DeltaSeconds, 18.0f);
		GetCharacterMovement()->MaxWalkSpeed = HTConstants::WalkSpeedCm;
	}

	if (ThrowReleasePulse > 0.0f)
	{
		ThrowReleasePulse = FMath::Max(0.0f, ThrowReleasePulse - DeltaSeconds * 4.5f);
	}

	if (HeldRockMesh)
	{
		HeldRockMesh->SetVisibility(!bIsEliminated && CurrentRocks > 0);
	}

	UpdateCameraRig(DeltaSeconds);
	UpdateProceduralAnimation(DeltaSeconds);

	if (IsLocallyControlled() && !bIsEliminated)
	{
		UpdateTrajectoryPreview();
	}
}

void AHTCharacter::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
{
	Super::SetupPlayerInputComponent(PlayerInputComponent);

	PlayerInputComponent->BindAxis(TEXT("MoveForward"), this, &AHTCharacter::MoveForward);
	PlayerInputComponent->BindAxis(TEXT("MoveRight"), this, &AHTCharacter::MoveRight);
	PlayerInputComponent->BindAxis(TEXT("Turn"), this, &APawn::AddControllerYawInput);
	PlayerInputComponent->BindAxis(TEXT("LookUp"), this, &APawn::AddControllerPitchInput);
	PlayerInputComponent->BindAxis(TEXT("Peek"), this, &AHTCharacter::HandlePeekAxis);

	PlayerInputComponent->BindAction(TEXT("Jump"), IE_Pressed, this, &ACharacter::Jump);
	PlayerInputComponent->BindAction(TEXT("Jump"), IE_Released, this, &ACharacter::StopJumping);
	PlayerInputComponent->BindAction(TEXT("CrouchToggle"), IE_Pressed, this, &AHTCharacter::ToggleCrouch);
	PlayerInputComponent->BindAction(TEXT("CrouchHold"), IE_Pressed, this, &AHTCharacter::StartCrouchHold);
	PlayerInputComponent->BindAction(TEXT("CrouchHold"), IE_Released, this, &AHTCharacter::StopCrouchHold);
	PlayerInputComponent->BindAction(TEXT("SwapShoulder"), IE_Pressed, this, &AHTCharacter::SwapCameraShoulder);
	PlayerInputComponent->BindAction(TEXT("ThrowRock"), IE_Pressed, this, &AHTCharacter::StartChargeThrow);
	PlayerInputComponent->BindAction(TEXT("ThrowRock"), IE_Released, this, &AHTCharacter::ReleaseChargeThrow);
	PlayerInputComponent->BindAction(TEXT("CancelThrow"), IE_Pressed, this, &AHTCharacter::CancelChargeThrow);
	PlayerInputComponent->BindAction(TEXT("PickupInteract"), IE_Pressed, this, &AHTCharacter::TryInteractPickup);
	PlayerInputComponent->BindAction(TEXT("RestartMatch"), IE_Pressed, this, &AHTCharacter::RequestRestartMatch);
}

void AHTCharacter::ApplyAvatarPreset(int32 PresetIndex)
{
	UMaterialInterface* StylizedMat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Materials/M_StylizedClean.M_StylizedClean"));
	if (!StylizedMat)
	{
		StylizedMat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
	}
	if (!StylizedMat)
	{
		return;
	}

	auto CreateColorMID = [&](const FLinearColor& Color) -> UMaterialInstanceDynamic*
	{
		UMaterialInstanceDynamic* MID = UMaterialInstanceDynamic::Create(StylizedMat, this);
		if (MID)
		{
			MID->SetVectorParameterValue(TEXT("BaseColor"), Color);
			MID->SetVectorParameterValue(TEXT("Color"), Color);
		}
		return MID;
	};

	ShirtMID = CreateColorMID(AHTPlayerState::GetShirtColorForPreset(PresetIndex));
	AccentMID = CreateColorMID(AHTPlayerState::GetAccentColorForPreset(PresetIndex));
	SkinMID = CreateColorMID(AHTPlayerState::GetSkinColorForPreset(PresetIndex));
	ShortsMID = CreateColorMID(FLinearColor::FromSRGBColor(FColor::FromHex(TEXT("2B2D42"))));
	DarkMID = CreateColorMID(FLinearColor::FromSRGBColor(FColor::FromHex(TEXT("1B1F2A"))));

	if (TorsoMesh && ShirtMID) { TorsoMesh->SetMaterial(0, ShirtMID); }
	if (ShortsMesh && ShortsMID) { ShortsMesh->SetMaterial(0, ShortsMID); }
	if (HeadMesh && SkinMID) { HeadMesh->SetMaterial(0, SkinMID); }
	if (LeftArmMesh && SkinMID) { LeftArmMesh->SetMaterial(0, SkinMID); }
	if (RightArmMesh && SkinMID) { RightArmMesh->SetMaterial(0, SkinMID); }
	if (LeftLegMesh && ShortsMID) { LeftLegMesh->SetMaterial(0, ShortsMID); }
	if (RightLegMesh && ShortsMID) { RightLegMesh->SetMaterial(0, ShortsMID); }
	if (HatMesh && AccentMID) { HatMesh->SetMaterial(0, AccentMID); }
	if (EyeLeftMesh && DarkMID) { EyeLeftMesh->SetMaterial(0, DarkMID); }
	if (EyeRightMesh && DarkMID) { EyeRightMesh->SetMaterial(0, DarkMID); }
}

bool AHTCharacter::TryAddRocks(int32 Count)
{
	if (!HasAuthority() || bIsEliminated || CurrentRocks >= MaxRocks || Count <= 0)
	{
		return false;
	}

	CurrentRocks = FMath::Min(MaxRocks, CurrentRocks + Count);
	return true;
}

void AHTCharacter::ReceiveRockDamage(int32 DamageAmount, AController* InstigatorController, const FVector& ImpactDirection, bool bHeadshot, bool bFullCharge)
{
	if (!HasAuthority() || bIsEliminated || SpawnProtectionRemaining > 0.0f || DamageAmount <= 0)
	{
		return;
	}

	Health = FMath::Max(0, Health - DamageAmount);

	// Snappy arcade knockback impulse
	const FVector HorizontalKnock = FVector(ImpactDirection.X, ImpactDirection.Y, 0.0f).GetSafeNormal();
	LaunchCharacter(HorizontalKnock * 550.0f + FVector(0.0f, 0.0f, 180.0f), false, false);

	const bool bFatal = (Health <= 0);
	if (InstigatorController)
	{
		if (AHTCharacter* AttackerChar = Cast<AHTCharacter>(InstigatorController->GetPawn()))
		{
			AttackerChar->Client_NotifyHitConfirmed(bHeadshot, bFatal);
		}
	}

	if (bFatal)
	{
		bIsEliminated = true;
		bIsChargingThrow = false;
		OnRep_IsEliminated();

		if (AHTGameMode* GM = GetWorld()->GetAuthGameMode<AHTGameMode>())
		{
			GM->HandleElimination(InstigatorController, GetController(), bHeadshot, bFullCharge);
		}
	}

	Multicast_OnHitFeedback(bHeadshot, bFatal);
}

void AHTCharacter::ExecuteBotThrow(const FVector& TargetDirection, float ChargeAlpha)
{
	if (!HasAuthority() || bIsEliminated || CurrentRocks <= 0 || ThrowCooldownRemaining > 0.0f)
	{
		return;
	}

	const FVector Muzzle = GetThrowMuzzleLocation();
	SpawnRockOnServer(Muzzle, TargetDirection.GetSafeNormal(), FMath::Clamp(ChargeAlpha, 0.15f, 1.0f));
}

void AHTCharacter::SetPeekInput(float NewPeekAxis)
{
	const float Clamped = FMath::Clamp(NewPeekAxis, -1.0f, 1.0f);
	if (FMath::IsNearlyEqual(ReplicatedPeekInput, Clamped, 0.05f))
	{
		return;
	}

	ReplicatedPeekInput = Clamped;
	if (!HasAuthority())
	{
		Server_SetPeekInput(Clamped);
	}
}

FVector AHTCharacter::GetThrowMuzzleLocation() const
{
	if (RightArmPivot)
	{
		return RightArmPivot->GetComponentLocation() + GetActorForwardVector() * 42.0f + FVector(0.0f, 0.0f, 14.0f);
	}
	return GetActorLocation() + FVector(0.0f, 0.0f, 45.0f) + GetActorForwardVector() * 45.0f;
}

float AHTCharacter::GetThrowSpeedForCharge(float ChargeAlpha) const
{
	return FMath::Lerp(HTConstants::MinThrowSpeedCm, HTConstants::MaxThrowSpeedCm, FMath::Clamp(ChargeAlpha, 0.0f, 1.0f));
}

void AHTCharacter::Landed(const FHitResult& Hit)
{
	Super::Landed(Hit);
	// Squash compression impulse on landing (just volleyball feel)
	SquashStretchZ = 0.78f;
	SquashVelocity = 1.8f;
}

void AHTCharacter::OnJumped_Implementation()
{
	Super::OnJumped_Implementation();
	// Stretch upward on jump launch
	SquashStretchZ = 1.24f;
	SquashVelocity = -1.6f;
}

void AHTCharacter::MoveForward(float Value)
{
	if (bIsEliminated || !Controller || FMath::IsNearlyZero(Value))
	{
		return;
	}

	const FRotator YawRot(0.0f, Controller->GetControlRotation().Yaw, 0.0f);
	const FVector Dir = FRotationMatrix(YawRot).GetUnitAxis(EAxis::X);
	AddMovementInput(Dir, Value);
}

void AHTCharacter::MoveRight(float Value)
{
	if (bIsEliminated || !Controller || FMath::IsNearlyZero(Value))
	{
		return;
	}

	const FRotator YawRot(0.0f, Controller->GetControlRotation().Yaw, 0.0f);
	const FVector Dir = FRotationMatrix(YawRot).GetUnitAxis(EAxis::Y);
	AddMovementInput(Dir, Value);
}

void AHTCharacter::HandlePeekAxis(float Value)
{
	if (bIsEliminated)
	{
		SetPeekInput(0.0f);
		return;
	}
	SetPeekInput(Value);
}

void AHTCharacter::ToggleCrouch()
{
	if (bIsEliminated) { return; }
	if (bIsCrouched) { UnCrouch(); }
	else { Crouch(); }
}

void AHTCharacter::StartCrouchHold()
{
	if (!bIsEliminated) { Crouch(); }
}

void AHTCharacter::StopCrouchHold()
{
	UnCrouch();
}

void AHTCharacter::SwapCameraShoulder()
{
	CameraShoulderSign = -CameraShoulderSign;
}

void AHTCharacter::StartChargeThrow()
{
	if (bIsEliminated || CurrentRocks <= 0 || ThrowCooldownRemaining > 0.0f)
	{
		return;
	}

	bIsChargingThrow = true;
	ThrowChargeAlpha = 0.0f;
	if (!HasAuthority())
	{
		Server_SetChargingState(true);
	}
}

void AHTCharacter::ReleaseChargeThrow()
{
	if (!bIsChargingThrow || bIsEliminated)
	{
		return;
	}

	const float FinalCharge = ThrowChargeAlpha;
	bIsChargingThrow = false;

	if (CurrentRocks > 0 && ThrowCooldownRemaining <= 0.0f)
	{
		FVector MuzzleOrigin;
		const FVector ThrowDir = ComputeAimThrowDirection(MuzzleOrigin);
		ThrowCooldownRemaining = HTConstants::ThrowCooldownSec;
		ThrowReleasePulse = 1.0f;

		if (HasAuthority())
		{
			SpawnRockOnServer(MuzzleOrigin, ThrowDir, FinalCharge);
		}
		else
		{
			Server_ThrowRock(MuzzleOrigin, ThrowDir, FinalCharge);
		}
	}
	else if (!HasAuthority())
	{
		Server_SetChargingState(false);
	}
}

void AHTCharacter::CancelChargeThrow()
{
	if (!bIsChargingThrow) { return; }
	bIsChargingThrow = false;
	ThrowChargeAlpha = 0.0f;
	if (!HasAuthority())
	{
		Server_SetChargingState(false);
	}
}

void AHTCharacter::TryInteractPickup()
{
	if (bIsEliminated || CurrentRocks >= MaxRocks || !GetWorld())
	{
		return;
	}

	for (TActorIterator<AHTRockPickup> It(GetWorld()); It; ++It)
	{
		AHTRockPickup* Pile = *It;
		if (IsValid(Pile) && Pile->IsAvailable() && FVector::DistSquared(GetActorLocation(), Pile->GetActorLocation()) <= FMath::Square(210.0f))
		{
			if (HasAuthority())
			{
				Pile->TryCollectByCharacter(this);
			}
			break;
		}
	}
}

void AHTCharacter::RequestRestartMatch()
{
	if (HasAuthority())
	{
		if (AHTGameMode* GM = GetWorld()->GetAuthGameMode<AHTGameMode>())
		{
			GM->RestartMatch();
		}
	}
	else
	{
		Server_RequestRestartMatch();
	}
}

void AHTCharacter::Server_SetPeekInput_Implementation(float NewPeekAxis)
{
	ReplicatedPeekInput = FMath::Clamp(NewPeekAxis, -1.0f, 1.0f);
}

void AHTCharacter::Server_SetChargingState_Implementation(bool bNewCharging)
{
	if (!bIsEliminated)
	{
		bIsChargingThrow = bNewCharging && (CurrentRocks > 0);
	}
}

void AHTCharacter::Server_ThrowRock_Implementation(FVector_NetQuantize LaunchOrigin, FVector_NetQuantizeNormal LaunchDirection, float ChargeAlpha)
{
	if (bIsEliminated || CurrentRocks <= 0 || ThrowCooldownRemaining > 0.0f)
	{
		bIsChargingThrow = false;
		return;
	}

	// Validate origin is near character to prevent remote spoofing
	const FVector SafeOrigin = FVector::DistSquared(LaunchOrigin, GetThrowMuzzleLocation()) < FMath::Square(140.0f)
		? FVector(LaunchOrigin)
		: GetThrowMuzzleLocation();

	SpawnRockOnServer(SafeOrigin, FVector(LaunchDirection).GetSafeNormal(), FMath::Clamp(ChargeAlpha, 0.0f, 1.0f));
}

void AHTCharacter::Server_RequestRestartMatch_Implementation()
{
	if (AHTGameMode* GM = GetWorld()->GetAuthGameMode<AHTGameMode>())
	{
		GM->RestartMatch();
	}
}

void AHTCharacter::SpawnRockOnServer(const FVector& LaunchOrigin, const FVector& LaunchDirection, float ChargeAlpha)
{
	if (!HasAuthority() || !GetWorld() || CurrentRocks <= 0)
	{
		return;
	}

	--CurrentRocks;
	bIsChargingThrow = false;
	ThrowCooldownRemaining = HTConstants::ThrowCooldownSec;

	const float Speed = GetThrowSpeedForCharge(ChargeAlpha);
	const FVector LaunchVelocity = LaunchDirection.GetSafeNormal() * Speed;

	FActorSpawnParameters Params;
	Params.Owner = this;
	Params.Instigator = this;
	Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;

	AHTRockProjectile* Rock = GetWorld()->SpawnActor<AHTRockProjectile>(
		RockProjectileClass ? *RockProjectileClass : AHTRockProjectile::StaticClass(),
		LaunchOrigin,
		LaunchDirection.Rotation(),
		Params);

	if (Rock)
	{
		Rock->InitializeThrow(GetController(), LaunchVelocity, ChargeAlpha);
	}

	Multicast_PlayThrowImpulse();
}

void AHTCharacter::Multicast_PlayThrowImpulse_Implementation()
{
	ThrowReleasePulse = 1.0f;
	SquashStretchZ = 1.12f;
}

void AHTCharacter::Multicast_OnHitFeedback_Implementation(bool bHeadshot, bool bFatal)
{
	HitFlashTimer = bFatal ? 0.45f : 0.22f;
	SquashStretchZ = bHeadshot ? 0.72f : 0.85f;
}

void AHTCharacter::Client_NotifyHitConfirmed_Implementation(bool bHeadshot, bool bEliminatedTarget)
{
	HitMarkerTimer = bEliminatedTarget ? 0.35f : 0.22f;
	bLastHitMarkerHeadshot = bHeadshot;
}

void AHTCharacter::OnRep_IsEliminated()
{
	if (bIsEliminated)
	{
		GetCharacterMovement()->DisableMovement();
		GetCapsuleComponent()->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		if (AvatarRoot)
		{
			AvatarRoot->SetRelativeRotation(FRotator(-85.0f, 0.0f, 15.0f));
		}
	}
}

void AHTCharacter::UpdateCameraRig(float DeltaSeconds)
{
	if (!CameraBoom || !FollowCamera)
	{
		return;
	}

	SmoothedPeekAlpha = FMath::FInterpTo(SmoothedPeekAlpha, ReplicatedPeekInput, DeltaSeconds, 12.0f);
	CurrentShoulderSign = FMath::FInterpTo(CurrentShoulderSign, CameraShoulderSign, DeltaSeconds, 10.0f);

	const float BaseHeight = bIsCrouched ? 38.0f : 72.0f;
	const float ShoulderY = (62.0f * CurrentShoulderSign) + (SmoothedPeekAlpha * HTConstants::PeekOffsetCm);
	CameraBoom->SocketOffset = FMath::VInterpTo(CameraBoom->SocketOffset, FVector(0.0f, ShoulderY, BaseHeight), DeltaSeconds, 14.0f);

	const float TargetFOV = bIsChargingThrow ? 60.0f : 72.0f;
	FollowCamera->FieldOfView = FMath::FInterpTo(FollowCamera->FieldOfView, TargetFOV, DeltaSeconds, 11.0f);
}

void AHTCharacter::UpdateProceduralAnimation(float DeltaSeconds)
{
	if (!AvatarRoot || !PelvisPivot || bIsEliminated)
	{
		return;
	}

	// 1. Elastic Squash & Stretch spring damper
	const float SpringK = 160.0f;
	const float Damping = 14.0f;
	const float SpringAccel = (1.0f - SquashStretchZ) * SpringK - SquashVelocity * Damping;
	SquashVelocity += SpringAccel * DeltaSeconds;
	SquashStretchZ = FMath::Clamp(SquashStretchZ + SquashVelocity * DeltaSeconds, 0.65f, 1.35f);
	const float InvXY = 1.0f / FMath::Sqrt(SquashStretchZ);
	AvatarRoot->SetRelativeScale3D(FVector(InvXY, InvXY, SquashStretchZ));

	// 2. Locomotion Gait & Acceleration Lean (snappy 60 FPS arcade feel)
	const FVector Vel = GetVelocity();
	const FVector HorizVel(Vel.X, Vel.Y, 0.0f);
	const float Speed = HorizVel.Size();
	const bool bInAir = GetCharacterMovement()->IsFalling();

	const FVector Accel = (HorizVel - PreviousHorizontalVel) / FMath::Max(DeltaSeconds, 0.008f);
	PreviousHorizontalVel = HorizVel;
	const FVector LocalAccel = GetActorTransform().InverseTransformVectorNoScale(Accel);

	const FRotator TargetLean(
		FMath::Clamp(-LocalAccel.X * 0.005f, -12.0f, 12.0f),
		0.0f,
		FMath::Clamp(LocalAccel.Y * 0.006f, -14.0f, 14.0f));
	SmoothedMoveLean = FMath::RInterpTo(SmoothedMoveLean, TargetLean, DeltaSeconds, 14.0f);

	const float SpeedRatio = FMath::Clamp(Speed / HTConstants::WalkSpeedCm, 0.0f, 1.0f);
	if (SpeedRatio > 0.05f && !bInAir)
	{
		GaitPhase += DeltaSeconds * FMath::Lerp(7.0f, 13.5f, SpeedRatio);
	}
	else
	{
		GaitPhase += DeltaSeconds * 2.5f;
	}

	const float RunBounce = (!bInAir && SpeedRatio > 0.05f) ? FMath::Abs(FMath::Sin(GaitPhase)) * 7.5f * SpeedRatio : FMath::Sin(GaitPhase) * 1.5f;
	const float BasePelvisZ = bIsCrouched ? 28.0f : 52.0f;
	const float PeekSideY = SmoothedPeekAlpha * 28.0f;
	PelvisPivot->SetRelativeLocation(FVector(0.0f, PeekSideY, BasePelvisZ + RunBounce));

	const float PeekRoll = SmoothedPeekAlpha * HTConstants::PeekLeanDeg;
	const float CrouchPitch = bIsCrouched ? -16.0f : 0.0f;
	const float ChargeYaw = -ThrowChargeAlpha * 26.0f + ThrowReleasePulse * 34.0f;
	PelvisPivot->SetRelativeRotation(FRotator(SmoothedMoveLean.Pitch + CrouchPitch, ChargeYaw, SmoothedMoveLean.Roll + PeekRoll));

	// 3. Head Look-At pitch tracking
	if (HeadPivot)
	{
		const FRotator AimRot = GetBaseAimRotation();
		const float RelPitch = FMath::Clamp(FMath::FindDeltaAngleDegrees(0.0f, AimRot.Pitch), -35.0f, 40.0f);
		HeadPivot->SetRelativeRotation(FRotator(RelPitch * 0.65f, -ChargeYaw * 0.7f, -PeekRoll * 0.35f));
	}

	// 4. Legs gait cycle
	const float LegSwing = bInAir ? 28.0f : (FMath::Sin(GaitPhase) * 38.0f * SpeedRatio);
	if (LeftLegPivot)
	{
		LeftLegPivot->SetRelativeRotation(FRotator(LegSwing, 0.0f, 0.0f));
	}
	if (RightLegPivot)
	{
		RightLegPivot->SetRelativeRotation(FRotator(bInAir ? -22.0f : -LegSwing, 0.0f, 0.0f));
	}

	// 5. Procedural Arms (Windup on Charge -> Whip Follow-Through on Throw)
	if (LeftArmPivot)
	{
		const float LeftPitch = bIsChargingThrow ? FMath::Lerp(20.0f, 65.0f, ThrowChargeAlpha) : (-LegSwing * 0.7f);
		LeftArmPivot->SetRelativeRotation(FRotator(LeftPitch, 0.0f, -12.0f));
	}
	if (RightArmPivot)
	{
		float RightPitch = LegSwing * 0.7f;
		if (ThrowReleasePulse > 0.05f)
		{
			RightPitch = FMath::Lerp(20.0f, 125.0f, ThrowReleasePulse);
		}
		else if (bIsChargingThrow)
		{
			RightPitch = FMath::Lerp(-35.0f, -135.0f, ThrowChargeAlpha);
		}
		else if (CurrentRocks > 0)
		{
			RightPitch = 30.0f + LegSwing * 0.25f;
		}
		RightArmPivot->SetRelativeRotation(FRotator(RightPitch, 0.0f, 14.0f));
	}
}

FVector AHTCharacter::ComputeAimThrowDirection(FVector& OutMuzzleOrigin) const
{
	OutMuzzleOrigin = GetThrowMuzzleLocation();

	if (FollowCamera && IsLocallyControlled())
	{
		const FVector CamLoc = FollowCamera->GetComponentLocation();
		const FVector CamFwd = FollowCamera->GetForwardVector();
		const FVector TraceEnd = CamLoc + CamFwd * 6000.0f;

		FHitResult AimHit;
		FCollisionQueryParams QueryParams;
		QueryParams.AddIgnoredActor(this);

		FVector AimPoint = TraceEnd;
		if (GetWorld()->LineTraceSingleByChannel(AimHit, CamLoc, TraceEnd, ECC_Visibility, QueryParams))
		{
			AimPoint = AimHit.ImpactPoint;
		}

		// Add subtle upward lob compensation so crosshair aligns intuitively with arcade throw arc
		FVector Dir = (AimPoint - OutMuzzleOrigin).GetSafeNormal();
		Dir.Z = FMath::Clamp(Dir.Z + 0.08f, -0.8f, 0.9f);
		return Dir.GetSafeNormal();
	}

	return GetBaseAimRotation().Vector();
}

void AHTCharacter::UpdateTrajectoryPreview()
{
	bArcHitsEnemy = false;
	if (!bIsChargingThrow || CurrentRocks <= 0 || !GetWorld())
	{
		return;
	}

	FVector MuzzleOrigin;
	const FVector LaunchDir = ComputeAimThrowDirection(MuzzleOrigin);
	const float Speed = GetThrowSpeedForCharge(ThrowChargeAlpha);

	FPredictProjectilePathParams PredictParams;
	PredictParams.StartLocation = MuzzleOrigin;
	PredictParams.LaunchVelocity = LaunchDir * Speed;
	PredictParams.bTraceWithCollision = true;
	PredictParams.ProjectileRadius = 14.0f;
	PredictParams.MaxSimTime = 1.8f;
	PredictParams.SimFrequency = 24.0f;
	PredictParams.OverrideGravityZ = -HTConstants::ThrowGravityCm;
	PredictParams.ActorsToIgnore.Add(this);
	PredictParams.TraceChannel = ECC_Visibility;

	FPredictProjectilePathResult PredictResult;
	const bool bHit = UGameplayStatics::PredictProjectilePath(this, PredictParams, PredictResult);

	if (bHit && Cast<AHTCharacter>(PredictResult.HitResult.GetActor()) != nullptr)
	{
		bArcHitsEnemy = true;
	}

	const FColor DotColor = bArcHitsEnemy
		? FColor(239, 71, 111)
		: (ThrowChargeAlpha >= HTConstants::FullChargeThreshold ? FColor(255, 159, 28) : FColor(255, 255, 255));

	for (int32 i = 1; i < PredictResult.PathData.Num(); i += 2)
	{
		const float Alpha = 1.0f - (static_cast<float>(i) / static_cast<float>(PredictResult.PathData.Num()));
		DrawDebugPoint(GetWorld(), PredictResult.PathData[i].Location, 7.0f * FMath::Max(Alpha, 0.35f), DotColor, false, 0.0f);
	}

	if (bHit)
	{
		DrawDebugCircle(
			GetWorld(),
			PredictResult.HitResult.ImpactPoint + PredictResult.HitResult.ImpactNormal * 3.0f,
			28.0f,
			20,
			DotColor,
			false,
			0.0f,
			0,
			2.5f,
			FVector::RightVector,
			FVector::ForwardVector,
			false);
	}
}
