#include "Combat/HTRockProjectile.h"
#include "HideAndThrow.h"
#include "Character/HTCharacter.h"
#include "Components/SphereComponent.h"
#include "Components/StaticMeshComponent.h"
#include "GameFramework/ProjectileMovementComponent.h"
#include "UObject/ConstructorHelpers.h"
#include "DrawDebugHelpers.h"

AHTRockProjectile::AHTRockProjectile()
{
	PrimaryActorTick.bCanEverTick = true;
	bReplicates = true;
	SetReplicateMovement(true);

	CollisionSphere = CreateDefaultSubobject<USphereComponent>(TEXT("CollisionSphere"));
	CollisionSphere->InitSphereRadius(14.0f);
	CollisionSphere->SetCollisionProfileName(TEXT("BlockAllDynamic"));
	CollisionSphere->SetCollisionResponseToChannel(ECC_Camera, ECR_Ignore);
	CollisionSphere->SetNotifyRigidBodyCollision(true);
	RootComponent = CollisionSphere;

	RockMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("RockMesh"));
	RockMesh->SetupAttachment(RootComponent);
	RockMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	RockMesh->SetRelativeScale3D(FVector(0.26f, 0.22f, 0.20f));

	static ConstructorHelpers::FObjectFinder<UStaticMesh> SphereMeshAsset(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	if (SphereMeshAsset.Succeeded())
	{
		RockMesh->SetStaticMesh(SphereMeshAsset.Object);
	}

	ProjectileMovement = CreateDefaultSubobject<UProjectileMovementComponent>(TEXT("ProjectileMovement"));
	ProjectileMovement->UpdatedComponent = CollisionSphere;
	ProjectileMovement->InitialSpeed = HTConstants::MinThrowSpeedCm;
	ProjectileMovement->MaxSpeed = 4000.0f;
	ProjectileMovement->bRotationFollowsVelocity = false;
	ProjectileMovement->bShouldBounce = true;
	ProjectileMovement->Bounciness = 0.48f;
	ProjectileMovement->Friction = 0.35f;
	ProjectileMovement->ProjectileGravityScale = HTConstants::ThrowGravityCm / 1850.0f;

	InitialLifeSpan = 4.5f;
	SpinRate = FRotator(480.0f, 340.0f, 220.0f);
}

void AHTRockProjectile::BeginPlay()
{
	Super::BeginPlay();

	CollisionSphere->OnComponentHit.AddDynamic(this, &AHTRockProjectile::OnRockHit);
	ProjectileMovement->OnProjectileBounce.AddDynamic(this, &AHTRockProjectile::OnRockBounce);

	if (APawn* InstigatorPawn = GetInstigator())
	{
		CollisionSphere->IgnoreActorWhenMoving(InstigatorPawn, true);
	}
}

void AHTRockProjectile::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);

	if (RockMesh && ProjectileMovement && ProjectileMovement->Velocity.SizeSquared() > 2500.0f)
	{
		RockMesh->AddLocalRotation(SpinRate * DeltaSeconds);
	}
}

void AHTRockProjectile::InitializeThrow(AController* InInstigatorController, const FVector& LaunchVelocity, float ChargeAlpha)
{
	ThrowerController = InInstigatorController;
	ThrowChargeAlpha = FMath::Clamp(ChargeAlpha, 0.0f, 1.0f);

	if (ProjectileMovement)
	{
		ProjectileMovement->Velocity = LaunchVelocity;
		ProjectileMovement->UpdateComponentVelocity();
	}

	// Slightly emphasize size on fully charged throws for crisp arcade readability
	const float ScaleBoost = FMath::Lerp(1.0f, 1.24f, ThrowChargeAlpha);
	if (RockMesh)
	{
		RockMesh->SetRelativeScale3D(FVector(0.26f, 0.22f, 0.20f) * ScaleBoost);
	}
}

void AHTRockProjectile::OnRockHit(UPrimitiveComponent* HitComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, FVector NormalImpulse, const FHitResult& Hit)
{
	if (!HasAuthority() || bHasDealtDamage || !OtherActor || OtherActor == GetInstigator())
	{
		return;
	}

	if (AHTCharacter* HitChar = Cast<AHTCharacter>(OtherActor))
	{
		bHasDealtDamage = true;

		const bool bIsHeadshot = (OtherComp != nullptr && OtherComp->ComponentHasTag(TEXT("HeadHitbox")));
		const bool bIsFullCharge = (ThrowChargeAlpha >= HTConstants::FullChargeThreshold);

		// Damage rules synced with Shared/game_constants.json:
		// Base 1 + FullCharge (+1) + Headshot (+1) => max 3 (instant KO on full-charge headshot)
		// Ricochet hits after a bounce deal at most 1 damage
		int32 FinalDamage = 1;
		if (BounceCount == 0)
		{
			if (bIsFullCharge)
			{
				FinalDamage += 1;
			}
			if (bIsHeadshot)
			{
				FinalDamage += 1;
			}
		}

		const FVector ImpactDir = ProjectileMovement ? ProjectileMovement->Velocity.GetSafeNormal() : GetActorForwardVector();
		HitChar->ReceiveRockDamage(FinalDamage, ThrowerController, ImpactDir, bIsHeadshot, bIsFullCharge && BounceCount == 0);
		Multicast_SpawnImpactFeedback(Hit.ImpactPoint, Hit.ImpactNormal, true, bIsHeadshot);

		Destroy();
	}
}

void AHTRockProjectile::OnRockBounce(const FHitResult& ImpactResult, const FVector& ImpactVelocity)
{
	if (!HasAuthority())
	{
		return;
	}

	++BounceCount;
	Multicast_SpawnImpactFeedback(ImpactResult.ImpactPoint, ImpactResult.ImpactNormal, false, false);

	if (BounceCount > MaxBounces)
	{
		SetLifeSpan(0.35f);
		if (ProjectileMovement)
		{
			ProjectileMovement->StopMovementImmediately();
		}
	}
}

void AHTRockProjectile::Multicast_SpawnImpactFeedback_Implementation(FVector ImpactLocation, FVector ImpactNormal, bool bHitCharacter, bool bHeadshot)
{
	// Stylized debug/arcade burst ring (can be swapped with a Niagara System asset in BP)
	if (UWorld* World = GetWorld())
	{
		const FColor RingColor = bHeadshot
			? FColor(255, 202, 58)
			: (bHitCharacter ? FColor(239, 71, 111) : FColor(242, 223, 196));
		DrawDebugSphere(World, ImpactLocation, bHeadshot ? 28.0f : 18.0f, 10, RingColor, false, 0.16f, 0, 2.0f);
	}
}
