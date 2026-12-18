#include "World/HTRockPickup.h"
#include "Character/HTCharacter.h"
#include "Components/SphereComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Net/UnrealNetwork.h"
#include "TimerManager.h"
#include "UObject/ConstructorHelpers.h"

AHTRockPickup::AHTRockPickup()
{
	PrimaryActorTick.bCanEverTick = true;
	bReplicates = true;

	PickupTrigger = CreateDefaultSubobject<USphereComponent>(TEXT("PickupTrigger"));
	PickupTrigger->InitSphereRadius(155.0f);
	PickupTrigger->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
	PickupTrigger->SetCollisionResponseToAllChannels(ECR_Ignore);
	PickupTrigger->SetCollisionResponseToChannel(ECC_Pawn, ECR_Overlap);
	RootComponent = PickupTrigger;

	static ConstructorHelpers::FObjectFinder<UStaticMesh> SphereAsset(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	static ConstructorHelpers::FObjectFinder<UStaticMesh> CylinderAsset(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));

	auto SetupRockMesh = [&](const TCHAR* Name, const FVector& RelLoc, const FVector& RelScale) -> TObjectPtr<UStaticMeshComponent>
	{
		UStaticMeshComponent* Comp = CreateDefaultSubobject<UStaticMeshComponent>(Name);
		Comp->SetupAttachment(RootComponent);
		Comp->SetRelativeLocation(RelLoc);
		Comp->SetRelativeScale3D(RelScale);
		Comp->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		if (SphereAsset.Succeeded())
		{
			Comp->SetStaticMesh(SphereAsset.Object);
		}
		return Comp;
	};

	RockVisualA = SetupRockMesh(TEXT("RockVisualA"), FVector(-14.0f, -8.0f, 16.0f), FVector(0.32f, 0.28f, 0.24f));
	RockVisualB = SetupRockMesh(TEXT("RockVisualB"), FVector(15.0f, 6.0f, 15.0f), FVector(0.28f, 0.25f, 0.22f));
	RockVisualC = SetupRockMesh(TEXT("RockVisualC"), FVector(0.0f, -2.0f, 34.0f), FVector(0.25f, 0.24f, 0.20f));

	GroundRingMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("GroundRingMesh"));
	GroundRingMesh->SetupAttachment(RootComponent);
	GroundRingMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 2.0f));
	GroundRingMesh->SetRelativeScale3D(FVector(0.95f, 0.95f, 0.02f));
	GroundRingMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	if (CylinderAsset.Succeeded())
	{
		GroundRingMesh->SetStaticMesh(CylinderAsset.Object);
	}
}

void AHTRockPickup::BeginPlay()
{
	Super::BeginPlay();

	if (bIsCenterPile)
	{
		RespawnDuration = 3.5f;
		RocksGranted = FMath::Max(RocksGranted, 3);
	}

	PickupTrigger->OnComponentBeginOverlap.AddDynamic(this, &AHTRockPickup::OnPickupOverlap);
	RefreshVisualState();
}

void AHTRockPickup::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);

	if (bIsAvailable && RockVisualC)
	{
		BobTime += DeltaSeconds * 3.2f;
		RockVisualC->SetRelativeLocation(FVector(0.0f, -2.0f, 34.0f + FMath::Sin(BobTime) * 4.0f));
		RockVisualC->AddLocalRotation(FRotator(0.0f, 55.0f * DeltaSeconds, 0.0f));
	}
}

void AHTRockPickup::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
	Super::GetLifetimeReplicatedProps(OutLifetimeProps);
	DOREPLIFETIME(AHTRockPickup, bIsAvailable);
}

bool AHTRockPickup::TryCollectByCharacter(AHTCharacter* Character)
{
	if (!HasAuthority() || !bIsAvailable || !IsValid(Character) || Character->IsEliminated())
	{
		return false;
	}

	if (Character->TryAddRocks(RocksGranted))
	{
		bIsAvailable = false;
		RefreshVisualState();

		FTimerHandle RespawnHandle;
		GetWorldTimerManager().SetTimer(RespawnHandle, this, &AHTRockPickup::RespawnPile, RespawnDuration, false);
		return true;
	}
	return false;
}

void AHTRockPickup::OnPickupOverlap(UPrimitiveComponent* OverlappedComp, AActor* OtherActor, UPrimitiveComponent* OtherComp, int32 OtherBodyIndex, bool bFromSweep, const FHitResult& SweepResult)
{
	if (HasAuthority())
	{
		if (AHTCharacter* HTChar = Cast<AHTCharacter>(OtherActor))
		{
			TryCollectByCharacter(HTChar);
		}
	}
}

void AHTRockPickup::OnRep_IsAvailable()
{
	RefreshVisualState();
}

void AHTRockPickup::RefreshVisualState()
{
	const bool bShow = bIsAvailable;
	if (RockVisualA) { RockVisualA->SetVisibility(bShow); }
	if (RockVisualB) { RockVisualB->SetVisibility(bShow); }
	if (RockVisualC) { RockVisualC->SetVisibility(bShow); }
	if (GroundRingMesh) { GroundRingMesh->SetVisibility(bShow); }
}

void AHTRockPickup::RespawnPile()
{
	bIsAvailable = true;
	RefreshVisualState();
}
